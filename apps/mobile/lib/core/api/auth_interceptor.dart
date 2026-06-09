import 'package:dio/dio.dart';
import '../storage/secure_storage.dart';
import 'auth_failure_notifier.dart';
import 'endpoints.dart';

/// Injects JWT access token into every request.
/// On 401, silently refreshes token and retries original request.
/// Queues concurrent requests while a refresh is in flight.
class AuthInterceptor extends Interceptor {
  AuthInterceptor(this._dio);

  final Dio _dio;
  bool _isRefreshing = false;
  final List<({
    RequestOptions options,
    ErrorInterceptorHandler handler,
  })> _pendingQueue = [];

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await SecureStorage.instance.getAccessToken();
    if (token != null) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final statusCode = err.response?.statusCode;
    // Skip refresh for the refresh endpoint itself to avoid infinite loops
    if (statusCode == 401 && err.requestOptions.path != Endpoints.refreshToken) {
      if (_isRefreshing) {
        _pendingQueue.add((options: err.requestOptions, handler: handler));
        return;
      }
      _isRefreshing = true;
      try {
        final refreshed = await _refresh();
        if (refreshed) {
          // Retry original request
          final retried = await _retry(err.requestOptions);
          handler.resolve(retried);
          // Drain queue
          for (final pending in _pendingQueue) {
            try {
              final r = await _retry(pending.options);
              pending.handler.resolve(r);
            } catch (e) {
              pending.handler.next(err);
            }
          }
        } else {
          await SecureStorage.instance.clear();
          AuthFailureNotifier.instance.notify(); // force re-login
          handler.next(err);
        }
      } catch (_) {
        await SecureStorage.instance.clear();
        AuthFailureNotifier.instance.notify(); // force re-login
        handler.next(err);
      } finally {
        _pendingQueue.clear();
        _isRefreshing = false;
      }
    } else {
      handler.next(err);
    }
  }

  Future<bool> _refresh() async {
    final refreshToken = await SecureStorage.instance.getRefreshToken();
    if (refreshToken == null) return false;
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        Endpoints.refreshToken,
        data: {'refreshToken': refreshToken},
        options: Options(headers: {'Authorization': null}),
      );
      final data = res.data!['data'] as Map<String, dynamic>;
      final newAccessToken = data['accessToken'] as String;
      // Refresh endpoint only returns new accessToken — keep existing refreshToken
      final newRefreshToken = data['refreshToken'] as String? ?? refreshToken;
      await SecureStorage.instance.saveTokens(
        accessToken:  newAccessToken,
        refreshToken: newRefreshToken,
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<Response<dynamic>> _retry(RequestOptions opts) async {
    final token = await SecureStorage.instance.getAccessToken();
    opts.headers['Authorization'] = 'Bearer $token';
    return _dio.fetch(opts);
  }
}
