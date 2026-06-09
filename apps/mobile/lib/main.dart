import 'package:flutter/material.dart';
// TODO: Uncomment after adding google-services.json / GoogleService-Info.plist:
// import 'package:firebase_core/firebase_core.dart';
// import 'firebase_options.dart';

import 'app.dart';
// import 'features/notifications/services/push_notification_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // ── Firebase initialization ────────────────────────────────
  // TODO: Add google-services.json (Android) and GoogleService-Info.plist (iOS)
  //       then uncomment the lines below:
  //
  // await Firebase.initializeApp(
  //   options: DefaultFirebaseOptions.currentPlatform,
  // );
  //
  // await PushNotificationService.instance.initialize();

  // ── (Dev only) Skip Firebase if not configured ─────────────
  // Remove this block once Firebase is set up:
  debugPrint('[main] Firebase not configured — push notifications disabled.');
  debugPrint('[main] To enable: add google-services.json + GoogleService-Info.plist');
  debugPrint('[main] API base URL: http://127.0.0.1:4000/api/v1  (iOS simulator ← active)');
  debugPrint('[main]              http://10.0.2.2:4000/api/v1    (Android emulator)');

  runApp(const CooApp());
}
