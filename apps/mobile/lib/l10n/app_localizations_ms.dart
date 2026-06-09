// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Malay (`ms`).
class AppLocalizationsMs extends AppLocalizations {
  AppLocalizationsMs([String locale = 'ms']) : super(locale);

  @override
  String get appName => 'Sistem COO';

  @override
  String get loginTitle => 'Log Masuk';

  @override
  String get loginEmail => 'E-mel';

  @override
  String get loginPassword => 'Kata Laluan';

  @override
  String get loginButton => 'Log Masuk';

  @override
  String get loginBiometric => 'Gunakan Biometrik';

  @override
  String get loginFooter =>
      'Pengguna yang diberi kuasa sahaja. Semua akses dilog dan diaudit.';

  @override
  String get mfaTitle => 'Pengesahan Dua Faktor';

  @override
  String get mfaInstruction => 'Masukkan kod 6 digit dari apl pengesah anda.';

  @override
  String get mfaVerify => 'Sahkan';

  @override
  String get mfaBack => 'Kembali ke log masuk';

  @override
  String get dashboardTitle => 'Papan Pemuka';

  @override
  String get dashboardPendingTasks => 'Tugas Tertunda';

  @override
  String get dashboardRecentApplications => 'Permohonan Terkini';

  @override
  String get applicationsTitle => 'Permohonan';

  @override
  String get applicationNew => 'Permohonan Baru';

  @override
  String get applicationFilterAll => 'Semua';

  @override
  String get applicationFilterDraft => 'Draf';

  @override
  String get applicationFilterPending => 'Tertunda';

  @override
  String get applicationFilterApproved => 'Diluluskan';

  @override
  String get applicationFilterRejected => 'Ditolak';

  @override
  String get applicationOfflineDrafts => 'Draf Luar Talian';

  @override
  String get applicationSubmit => 'Hantar Permohonan';

  @override
  String get applicationSaveDraft => 'Simpan Draf';

  @override
  String get applicationAutoSaving => 'Menyimpan secara luar talian';

  @override
  String get taskQueueTitle => 'Baris Gilir Tugas';

  @override
  String get taskApprove => 'Lulus';

  @override
  String get taskReject => 'Tolak';

  @override
  String get taskRework => 'Minta Kerja Semula';

  @override
  String get taskRemarksLabel => 'Ulasan';

  @override
  String get taskRemarksHint => 'Masukkan sebab...';

  @override
  String get taskNoPending => 'Tiada tugas tertunda 🎉';

  @override
  String get certificatesTitle => 'Sijil';

  @override
  String get certificateSearch => 'Cari mengikut no sijil...';

  @override
  String get certificateDownloadPdf => 'Muat Turun PDF';

  @override
  String get certificateShare => 'Kongsi';

  @override
  String get verifyTitle => 'Imbas Kod QR';

  @override
  String get verifyScanInstruction => 'Arahkan kamera ke kod QR sijil COO';

  @override
  String get verifyResultTitle => 'Keputusan Pengesahan';

  @override
  String get verifyScanAgain => 'Imbas Semula';

  @override
  String get verifyStatusValid => 'SAH';

  @override
  String get verifyStatusRevoked => 'DIBATALKAN';

  @override
  String get verifyStatusNotFound => 'Tidak Dijumpai';

  @override
  String get verifyValidMessage => 'Sijil ini tulen dan sah';

  @override
  String get verifyRevokedMessage => 'Sijil ini telah dibatalkan';

  @override
  String get notificationsTitle => 'Pemberitahuan';

  @override
  String get notificationsEmpty => 'Tiada pemberitahuan lagi';

  @override
  String get logout => 'Log Keluar';

  @override
  String get cancel => 'Batal';

  @override
  String get confirm => 'Sahkan';

  @override
  String get refresh => 'Muat Semula';

  @override
  String get errorRetry => 'Cuba Semula';
}
