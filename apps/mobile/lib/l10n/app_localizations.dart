import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_ms.dart';
import 'app_localizations_zh.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
      : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
  ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('ms'),
    Locale('zh')
  ];

  /// Application name
  ///
  /// In en, this message translates to:
  /// **'COO System'**
  String get appName;

  /// No description provided for @loginTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign In'**
  String get loginTitle;

  /// No description provided for @loginEmail.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get loginEmail;

  /// No description provided for @loginPassword.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get loginPassword;

  /// No description provided for @loginButton.
  ///
  /// In en, this message translates to:
  /// **'Sign In'**
  String get loginButton;

  /// No description provided for @loginBiometric.
  ///
  /// In en, this message translates to:
  /// **'Use Biometrics'**
  String get loginBiometric;

  /// No description provided for @loginFooter.
  ///
  /// In en, this message translates to:
  /// **'Authorised users only. All access is logged and audited.'**
  String get loginFooter;

  /// No description provided for @mfaTitle.
  ///
  /// In en, this message translates to:
  /// **'Two-Factor Authentication'**
  String get mfaTitle;

  /// No description provided for @mfaInstruction.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit code from your authenticator app.'**
  String get mfaInstruction;

  /// No description provided for @mfaVerify.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get mfaVerify;

  /// No description provided for @mfaBack.
  ///
  /// In en, this message translates to:
  /// **'Back to login'**
  String get mfaBack;

  /// No description provided for @dashboardTitle.
  ///
  /// In en, this message translates to:
  /// **'Dashboard'**
  String get dashboardTitle;

  /// No description provided for @dashboardPendingTasks.
  ///
  /// In en, this message translates to:
  /// **'Pending Tasks'**
  String get dashboardPendingTasks;

  /// No description provided for @dashboardRecentApplications.
  ///
  /// In en, this message translates to:
  /// **'Recent Applications'**
  String get dashboardRecentApplications;

  /// No description provided for @applicationsTitle.
  ///
  /// In en, this message translates to:
  /// **'Applications'**
  String get applicationsTitle;

  /// No description provided for @applicationNew.
  ///
  /// In en, this message translates to:
  /// **'New Application'**
  String get applicationNew;

  /// No description provided for @applicationFilterAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get applicationFilterAll;

  /// No description provided for @applicationFilterDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get applicationFilterDraft;

  /// No description provided for @applicationFilterPending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get applicationFilterPending;

  /// No description provided for @applicationFilterApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get applicationFilterApproved;

  /// No description provided for @applicationFilterRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get applicationFilterRejected;

  /// No description provided for @applicationOfflineDrafts.
  ///
  /// In en, this message translates to:
  /// **'Offline Drafts'**
  String get applicationOfflineDrafts;

  /// No description provided for @applicationSubmit.
  ///
  /// In en, this message translates to:
  /// **'Submit Application'**
  String get applicationSubmit;

  /// No description provided for @applicationSaveDraft.
  ///
  /// In en, this message translates to:
  /// **'Save Draft'**
  String get applicationSaveDraft;

  /// No description provided for @applicationAutoSaving.
  ///
  /// In en, this message translates to:
  /// **'Auto-saving offline'**
  String get applicationAutoSaving;

  /// No description provided for @taskQueueTitle.
  ///
  /// In en, this message translates to:
  /// **'Task Queue'**
  String get taskQueueTitle;

  /// No description provided for @taskApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get taskApprove;

  /// No description provided for @taskReject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get taskReject;

  /// No description provided for @taskRework.
  ///
  /// In en, this message translates to:
  /// **'Request Rework'**
  String get taskRework;

  /// No description provided for @taskRemarksLabel.
  ///
  /// In en, this message translates to:
  /// **'Remarks'**
  String get taskRemarksLabel;

  /// No description provided for @taskRemarksHint.
  ///
  /// In en, this message translates to:
  /// **'Enter reason...'**
  String get taskRemarksHint;

  /// No description provided for @taskNoPending.
  ///
  /// In en, this message translates to:
  /// **'No pending tasks 🎉'**
  String get taskNoPending;

  /// No description provided for @certificatesTitle.
  ///
  /// In en, this message translates to:
  /// **'Certificates'**
  String get certificatesTitle;

  /// No description provided for @certificateSearch.
  ///
  /// In en, this message translates to:
  /// **'Search by certificate no...'**
  String get certificateSearch;

  /// No description provided for @certificateDownloadPdf.
  ///
  /// In en, this message translates to:
  /// **'Download PDF'**
  String get certificateDownloadPdf;

  /// No description provided for @certificateShare.
  ///
  /// In en, this message translates to:
  /// **'Share'**
  String get certificateShare;

  /// No description provided for @verifyTitle.
  ///
  /// In en, this message translates to:
  /// **'Scan QR Code'**
  String get verifyTitle;

  /// No description provided for @verifyScanInstruction.
  ///
  /// In en, this message translates to:
  /// **'Point camera at COO certificate QR code'**
  String get verifyScanInstruction;

  /// No description provided for @verifyResultTitle.
  ///
  /// In en, this message translates to:
  /// **'Verification Result'**
  String get verifyResultTitle;

  /// No description provided for @verifyScanAgain.
  ///
  /// In en, this message translates to:
  /// **'Scan Again'**
  String get verifyScanAgain;

  /// No description provided for @verifyStatusValid.
  ///
  /// In en, this message translates to:
  /// **'VALID'**
  String get verifyStatusValid;

  /// No description provided for @verifyStatusRevoked.
  ///
  /// In en, this message translates to:
  /// **'REVOKED'**
  String get verifyStatusRevoked;

  /// No description provided for @verifyStatusNotFound.
  ///
  /// In en, this message translates to:
  /// **'Not Found'**
  String get verifyStatusNotFound;

  /// No description provided for @verifyValidMessage.
  ///
  /// In en, this message translates to:
  /// **'This certificate is genuine and valid'**
  String get verifyValidMessage;

  /// No description provided for @verifyRevokedMessage.
  ///
  /// In en, this message translates to:
  /// **'This certificate has been revoked'**
  String get verifyRevokedMessage;

  /// No description provided for @notificationsTitle.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notificationsTitle;

  /// No description provided for @notificationsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No notifications yet'**
  String get notificationsEmpty;

  /// No description provided for @logout.
  ///
  /// In en, this message translates to:
  /// **'Logout'**
  String get logout;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirm;

  /// No description provided for @refresh.
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get refresh;

  /// No description provided for @errorRetry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get errorRetry;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'ms', 'zh'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'ms':
      return AppLocalizationsMs();
    case 'zh':
      return AppLocalizationsZh();
  }

  throw FlutterError(
      'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
      'an issue with the localizations generation tool. Please file an issue '
      'on GitHub with a reproducible sample app and the gen-l10n configuration '
      'that was used.');
}
