// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Chinese (`zh`).
class AppLocalizationsZh extends AppLocalizations {
  AppLocalizationsZh([String locale = 'zh']) : super(locale);

  @override
  String get appName => '产地证系统';

  @override
  String get loginTitle => '登录';

  @override
  String get loginEmail => '电子邮件';

  @override
  String get loginPassword => '密码';

  @override
  String get loginButton => '登录';

  @override
  String get loginBiometric => '使用生物识别';

  @override
  String get loginFooter => '仅限授权用户。所有访问均被记录和审计。';

  @override
  String get mfaTitle => '双因素认证';

  @override
  String get mfaInstruction => '请输入身份验证器应用中的6位验证码。';

  @override
  String get mfaVerify => '验证';

  @override
  String get mfaBack => '返回登录';

  @override
  String get dashboardTitle => '仪表盘';

  @override
  String get dashboardPendingTasks => '待处理任务';

  @override
  String get dashboardRecentApplications => '最近申请';

  @override
  String get applicationsTitle => '申请';

  @override
  String get applicationNew => '新申请';

  @override
  String get applicationFilterAll => '全部';

  @override
  String get applicationFilterDraft => '草稿';

  @override
  String get applicationFilterPending => '待审';

  @override
  String get applicationFilterApproved => '已批准';

  @override
  String get applicationFilterRejected => '已拒绝';

  @override
  String get applicationOfflineDrafts => '离线草稿';

  @override
  String get applicationSubmit => '提交申请';

  @override
  String get applicationSaveDraft => '保存草稿';

  @override
  String get applicationAutoSaving => '正在离线保存';

  @override
  String get taskQueueTitle => '任务队列';

  @override
  String get taskApprove => '批准';

  @override
  String get taskReject => '拒绝';

  @override
  String get taskRework => '要求返工';

  @override
  String get taskRemarksLabel => '备注';

  @override
  String get taskRemarksHint => '请输入原因...';

  @override
  String get taskNoPending => '暂无待处理任务 🎉';

  @override
  String get certificatesTitle => '证书';

  @override
  String get certificateSearch => '按证书编号搜索...';

  @override
  String get certificateDownloadPdf => '下载PDF';

  @override
  String get certificateShare => '分享';

  @override
  String get verifyTitle => '扫描二维码';

  @override
  String get verifyScanInstruction => '将摄像头对准产地证二维码';

  @override
  String get verifyResultTitle => '验证结果';

  @override
  String get verifyScanAgain => '重新扫描';

  @override
  String get verifyStatusValid => '有效';

  @override
  String get verifyStatusRevoked => '已撤销';

  @override
  String get verifyStatusNotFound => '未找到';

  @override
  String get verifyValidMessage => '此证书真实有效';

  @override
  String get verifyRevokedMessage => '此证书已被撤销';

  @override
  String get notificationsTitle => '通知';

  @override
  String get notificationsEmpty => '暂无通知';

  @override
  String get logout => '退出';

  @override
  String get cancel => '取消';

  @override
  String get confirm => '确认';

  @override
  String get refresh => '刷新';

  @override
  String get errorRetry => '重试';
}
