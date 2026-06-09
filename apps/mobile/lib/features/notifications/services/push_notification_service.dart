import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

// ════════════════════════════════════════════════════════════════════════════
// STUB — Firebase not yet configured.
//
// To activate push notifications:
//   1. Add real google-services.json  (android/app/)
//   2. Add real GoogleService-Info.plist  (ios/Runner/)
//   3. In pubspec.yaml, uncomment:
//        firebase_core, firebase_messaging, flutter_local_notifications
//   4. Run `flutterfire configure` to generate firebase_options.dart
//   5. Replace this file with the full implementation from git history / spec.
// ════════════════════════════════════════════════════════════════════════════

class PushNotificationService {
  PushNotificationService._();
  static final PushNotificationService instance = PushNotificationService._();

  GoRouter? _router;
  void setRouter(GoRouter router) => _router = router;

  String? get fcmToken => null;

  Future<void> initialize() async {
    debugPrint('[PushNotificationService] Firebase not configured — stub mode.');
    debugPrint('[PushNotificationService] See TODO comments in this file to activate.');
  }
}
