/// API endpoint constants — all paths relative to [ApiClient.baseUrl].
class Endpoints {
  Endpoints._();

  // ── Auth ──────────────────────────────────────────────────
  static const String login           = '/auth/login';
  static const String refreshToken    = '/auth/refresh';
  static const String logout          = '/auth/logout';
  static const String registerFcm     = '/auth/fcm-token';

  // ── Applications ──────────────────────────────────────────
  static const String applications    = '/applications';
  static String applicationById(String id) => '/applications/$id';
  static String submitApplication(String id) => '/applications/$id/submit';

  // ── Workflow tasks ────────────────────────────────────────
  static const String tasks           = '/tasks/my-queue';
  static String taskById(String id)   => '/tasks/$id';
  static String taskAction(String id, String action) => '/tasks/$id/$action';

  // ── Certificates ─────────────────────────────────────────
  static const String certificates    = '/certificates';
  static String certificateById(String id) => '/certificates/$id';
  static String certificatePdf(String id)  => '/certificates/$id/pdf';

  // ── Verification (public) ─────────────────────────────────
  static String verifyCertificate(String no) => '/verify/$no';

  // ── Notifications ─────────────────────────────────────────
  static const String notifications   = '/notifications';
  static String markNotifRead(String id) => '/notifications/$id/read';
}
