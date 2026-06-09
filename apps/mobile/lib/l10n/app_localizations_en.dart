// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'COO System';

  @override
  String get loginTitle => 'Sign In';

  @override
  String get loginEmail => 'Email';

  @override
  String get loginPassword => 'Password';

  @override
  String get loginButton => 'Sign In';

  @override
  String get loginBiometric => 'Use Biometrics';

  @override
  String get loginFooter =>
      'Authorised users only. All access is logged and audited.';

  @override
  String get mfaTitle => 'Two-Factor Authentication';

  @override
  String get mfaInstruction =>
      'Enter the 6-digit code from your authenticator app.';

  @override
  String get mfaVerify => 'Verify';

  @override
  String get mfaBack => 'Back to login';

  @override
  String get dashboardTitle => 'Dashboard';

  @override
  String get dashboardPendingTasks => 'Pending Tasks';

  @override
  String get dashboardRecentApplications => 'Recent Applications';

  @override
  String get applicationsTitle => 'Applications';

  @override
  String get applicationNew => 'New Application';

  @override
  String get applicationFilterAll => 'All';

  @override
  String get applicationFilterDraft => 'Draft';

  @override
  String get applicationFilterPending => 'Pending';

  @override
  String get applicationFilterApproved => 'Approved';

  @override
  String get applicationFilterRejected => 'Rejected';

  @override
  String get applicationOfflineDrafts => 'Offline Drafts';

  @override
  String get applicationSubmit => 'Submit Application';

  @override
  String get applicationSaveDraft => 'Save Draft';

  @override
  String get applicationAutoSaving => 'Auto-saving offline';

  @override
  String get taskQueueTitle => 'Task Queue';

  @override
  String get taskApprove => 'Approve';

  @override
  String get taskReject => 'Reject';

  @override
  String get taskRework => 'Request Rework';

  @override
  String get taskRemarksLabel => 'Remarks';

  @override
  String get taskRemarksHint => 'Enter reason...';

  @override
  String get taskNoPending => 'No pending tasks 🎉';

  @override
  String get certificatesTitle => 'Certificates';

  @override
  String get certificateSearch => 'Search by certificate no...';

  @override
  String get certificateDownloadPdf => 'Download PDF';

  @override
  String get certificateShare => 'Share';

  @override
  String get verifyTitle => 'Scan QR Code';

  @override
  String get verifyScanInstruction => 'Point camera at COO certificate QR code';

  @override
  String get verifyResultTitle => 'Verification Result';

  @override
  String get verifyScanAgain => 'Scan Again';

  @override
  String get verifyStatusValid => 'VALID';

  @override
  String get verifyStatusRevoked => 'REVOKED';

  @override
  String get verifyStatusNotFound => 'Not Found';

  @override
  String get verifyValidMessage => 'This certificate is genuine and valid';

  @override
  String get verifyRevokedMessage => 'This certificate has been revoked';

  @override
  String get notificationsTitle => 'Notifications';

  @override
  String get notificationsEmpty => 'No notifications yet';

  @override
  String get logout => 'Logout';

  @override
  String get cancel => 'Cancel';

  @override
  String get confirm => 'Confirm';

  @override
  String get refresh => 'Refresh';

  @override
  String get errorRetry => 'Retry';
}
