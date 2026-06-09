// lib/shared/models/certificate.dart
// Hand-written model — maps real API /certificates response.

enum CertStatus { issued, revoked, expired, suspended, active;
  static CertStatus fromApi(String? v) => switch (v?.toUpperCase()) {
    'ISSUED'    => CertStatus.issued,
    'REVOKED'   => CertStatus.revoked,
    'EXPIRED'   => CertStatus.expired,
    'SUSPENDED' => CertStatus.suspended,
    'ACTIVE'    => CertStatus.active,
    _           => CertStatus.issued,
  };
}

class Certificate {
  final String  id;
  final String  certificateNo;
  final String  serialNo;
  final String  cooType;   // from nested application.cooType
  final CertStatus status;
  final String  orgId;
  final String  orgName;   // from nested application.organization.name
  final String  applicationId;
  final String? fileKey;
  final String? qrCodeData;
  final bool    isRevoked;
  final String? revokeReason;
  final DateTime? issuedAt;
  final DateTime? validFrom;
  final DateTime? validTo;
  final DateTime  createdAt;

  const Certificate({
    required this.id,
    required this.certificateNo,
    required this.serialNo,
    required this.cooType,
    required this.status,
    required this.orgId,
    required this.orgName,
    required this.applicationId,
    this.fileKey,
    this.qrCodeData,
    required this.isRevoked,
    this.revokeReason,
    this.issuedAt,
    this.validFrom,
    this.validTo,
    required this.createdAt,
  });

  factory Certificate.fromJson(Map<String, dynamic> json) {
    // Nested application → org info
    final app  = json['application'] as Map<String, dynamic>?;
    final org  = app?['organization'] as Map<String, dynamic>?;
    final orgName = org?['name'] as String?
        ?? org?['registeredName'] as String?
        ?? app?['orgId'] as String?
        ?? '';
    final cooType = app?['cooType'] as String? ?? '';
    final orgId   = app?['orgId']  as String? ?? '';

    return Certificate(
      id:            json['id']            as String,
      certificateNo: json['certificateNo'] as String? ?? '',
      serialNo:      json['serialNo']      as String? ?? '',
      cooType:       cooType,
      status:        CertStatus.fromApi(json['status'] as String?),
      orgId:         orgId,
      orgName:       orgName,
      applicationId: json['applicationId'] as String? ?? '',
      fileKey:       json['fileKey']       as String?,
      qrCodeData:    json['qrCodeData']    as String?,
      isRevoked:     json['isRevoked']     as bool? ?? false,
      revokeReason:  json['revokeReason']  as String?,
      issuedAt:  _parseDate(json['issuedAt']),
      validFrom: _parseDate(json['validFrom']),
      validTo:   _parseDate(json['validTo']),
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now(),
    );
  }

  static DateTime? _parseDate(dynamic v) =>
      v != null ? DateTime.tryParse(v as String) : null;
}
