import 'dart:convert';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';
import '../../../core/storage/secure_storage.dart';

class AuthRepository {
  final _client = ApiClient.instance;
  final _storage = SecureStorage.instance;

  /// Email + password login. Returns user data on success.
  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    final res = await _client.post<Map<String, dynamic>>(
      Endpoints.login,
      data: {'email': email, 'password': password},
    );
    final body = res.data!['data'] as Map<String, dynamic>;
    final accessToken  = body['accessToken']  as String;
    final refreshToken = body['refreshToken'] as String;
    await _storage.saveTokens(
      accessToken:  accessToken,
      refreshToken: refreshToken,
    );
    final user = body['user'] as Map<String, dynamic>;

    // tenantId may not be in the user object — decode from JWT payload instead
    final tenantId = user['tenantId'] as String?
        ?? _tenantIdFromJwt(accessToken)
        ?? '';

    await _storage.saveSession(
      userId:   user['id'] as String,
      tenantId: tenantId,
      email:    user['email'] as String,
    );
    return user;
  }

  /// Verify TOTP/OTP for MFA.
  Future<Map<String, dynamic>> verifyMfa({
    required String userId,
    required String code,
  }) async {
    final res = await _client.post<Map<String, dynamic>>(
      '/auth/mfa/verify',
      data: {'userId': userId, 'code': code},
    );
    final body = res.data!['data'] as Map<String, dynamic>;
    final accessToken  = body['accessToken']  as String;
    final refreshToken = body['refreshToken'] as String;
    await _storage.saveTokens(
      accessToken:  accessToken,
      refreshToken: refreshToken,
    );
    final user = body['user'] as Map<String, dynamic>;
    final tenantId = user['tenantId'] as String?
        ?? _tenantIdFromJwt(accessToken)
        ?? '';
    await _storage.saveSession(
      userId:   user['id'] as String,
      tenantId: tenantId,
      email:    user['email'] as String,
    );
    return user;
  }

  /// Decodes the JWT payload to extract the tenant ID (`tid` claim).
  String? _tenantIdFromJwt(String token) {
    try {
      final parts = token.split('.');
      if (parts.length != 3) return null;
      // Base64url → base64 padding
      var payload = parts[1];
      payload += '=' * ((4 - payload.length % 4) % 4);
      final decoded = utf8.decode(base64Url.decode(payload));
      final map = json.decode(decoded) as Map<String, dynamic>;
      return map['tid'] as String?;
    } catch (_) {
      return null;
    }
  }

  /// Register FCM device token with backend.
  Future<void> registerFcmToken(String fcmToken) async {
    try {
      await _client.post(
        Endpoints.registerFcm,
        data: {'fcmToken': fcmToken},
      );
    } catch (_) {
      // Non-critical — fail silently
    }
  }

  Future<void> logout() async {
    try { await _client.post(Endpoints.logout); } catch (_) {}
    await _storage.clear();
  }

  Future<bool> hasValidSession() async {
    final token = await _storage.getAccessToken();
    return token != null && token.isNotEmpty;
  }
}
