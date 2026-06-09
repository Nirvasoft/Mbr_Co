import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Wraps [FlutterSecureStorage] to store JWT tokens and session metadata.
class SecureStorage {
  SecureStorage._() : _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
  );

  static final SecureStorage instance = SecureStorage._();

  final FlutterSecureStorage _storage;

  static const _kAccessToken  = 'access_token';
  static const _kRefreshToken = 'refresh_token';
  static const _kUserId       = 'user_id';
  static const _kTenantId     = 'tenant_id';
  static const _kUserEmail    = 'user_email';

  // ── Tokens ───────────────────────────────────────────────

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await Future.wait([
      _storage.write(key: _kAccessToken,  value: accessToken),
      _storage.write(key: _kRefreshToken, value: refreshToken),
    ]);
  }

  Future<String?> getAccessToken()  => _storage.read(key: _kAccessToken);
  Future<String?> getRefreshToken() => _storage.read(key: _kRefreshToken);

  Future<void> saveSession({
    required String userId,
    required String tenantId,
    required String email,
  }) async {
    await Future.wait([
      _storage.write(key: _kUserId,    value: userId),
      _storage.write(key: _kTenantId,  value: tenantId),
      _storage.write(key: _kUserEmail, value: email),
    ]);
  }

  Future<String?> getUserId()    => _storage.read(key: _kUserId);
  Future<String?> getTenantId()  => _storage.read(key: _kTenantId);
  Future<String?> getUserEmail() => _storage.read(key: _kUserEmail);

  Future<void> clear() => _storage.deleteAll();
}
