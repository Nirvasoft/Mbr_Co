import 'package:dio/dio.dart';
import 'auth_interceptor.dart';

/// Base URL for development.
/// Android emulator → 10.0.2.2 maps to host machine's localhost.
/// iOS simulator    → use 127.0.0.1.
/// Physical device  → replace with your machine's LAN IP (e.g. 192.168.1.x).
///
/// TODO: replace with deployed server URL for staging/production.
const String kBaseUrl = 'http://127.0.0.1:4000/api/v1'; // iOS simulator → port 4000

/// Singleton Dio client with auth interceptors.
class ApiClient {
  ApiClient._() {
    _dio = Dio(
      BaseOptions(
        baseUrl: kBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 30),
        headers: {'Content-Type': 'application/json'},
      ),
    );

    _dio.interceptors.addAll([
      AuthInterceptor(_dio),
      LogInterceptor(
        requestBody: true,
        responseBody: true,
        logPrint: (o) => debugPrint(o.toString()),
      ),
    ]);
  }

  static final ApiClient instance = ApiClient._();

  late final Dio _dio;

  Dio get dio => _dio;

  // ── Convenience methods ───────────────────────────────────

  Future<Response<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) =>
      _dio.get<T>(path, queryParameters: queryParameters, options: options);

  Future<Response<T>> post<T>(
    String path, {
    Object? data,
    Options? options,
  }) =>
      _dio.post<T>(path, data: data, options: options);

  Future<Response<T>> put<T>(
    String path, {
    Object? data,
    Options? options,
  }) =>
      _dio.put<T>(path, data: data, options: options);

  Future<Response<T>> patch<T>(
    String path, {
    Object? data,
    Options? options,
  }) =>
      _dio.patch<T>(path, data: data, options: options);

  Future<Response<T>> delete<T>(String path) => _dio.delete<T>(path);
}

// ignore: avoid_print
void debugPrint(String msg) => print(msg);
