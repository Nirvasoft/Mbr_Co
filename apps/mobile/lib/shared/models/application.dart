// lib/shared/models/application.dart
// Hand-written model (no Freezed) — maps real API response shape.

enum ApplicationStatus {
  draft,
  submitted,
  pending,
  underReview,
  approved,
  rejected,
  reworkRequired,
  issued,
  cancelled;

  /// Parse case-insensitive strings from the API (e.g. "DRAFT", "UNDER_REVIEW").
  static ApplicationStatus fromApi(String? value) {
    if (value == null) return ApplicationStatus.draft;
    switch (value.toUpperCase()) {
      case 'DRAFT':           return ApplicationStatus.draft;
      case 'SUBMITTED':       return ApplicationStatus.submitted;
      case 'PENDING':         return ApplicationStatus.pending;
      case 'UNDER_REVIEW':    return ApplicationStatus.underReview;
      case 'APPROVED':        return ApplicationStatus.approved;
      case 'REJECTED':        return ApplicationStatus.rejected;
      case 'REWORK_REQUIRED': return ApplicationStatus.reworkRequired;
      case 'ISSUED':          return ApplicationStatus.issued;
      case 'CANCELLED':       return ApplicationStatus.cancelled;
      default:                return ApplicationStatus.draft;
    }
  }
}

class Application {
  final String id;
  final String applicationNo;
  final String cooType;
  final ApplicationStatus status;
  final String orgId;
  final String orgName;
  final String? assignedTo;
  final String? certificateNo;
  final Map<String, dynamic>? formData;
  final DateTime createdAt;
  final DateTime updatedAt;
  final DateTime? submittedAt;

  const Application({
    required this.id,
    required this.applicationNo,
    required this.cooType,
    required this.status,
    required this.orgId,
    required this.orgName,
    this.assignedTo,
    this.certificateNo,
    this.formData,
    required this.createdAt,
    required this.updatedAt,
    this.submittedAt,
  });

  factory Application.fromJson(Map<String, dynamic> json) {
    // orgName comes from nested organization object or falls back to orgId
    final org = json['organization'] as Map<String, dynamic>?;
    final orgName = org?['name'] as String?
        ?? org?['registeredName'] as String?
        ?? json['orgId'] as String? ?? '';

    return Application(
      id:            json['id'] as String,
      applicationNo: json['applicationNo'] as String? ?? '',
      cooType:       json['cooType'] as String? ?? '',
      status:        ApplicationStatus.fromApi(json['status'] as String?),
      orgId:         json['orgId'] as String? ?? '',
      orgName:       orgName,
      assignedTo:    json['submittedBy'] as String?,
      certificateNo: json['certificateNo'] as String?,
      formData:      json['formData'] as Map<String, dynamic>?,
      createdAt:     DateTime.tryParse(json['createdAt'] as String? ?? '') ?? DateTime.now(),
      updatedAt:     DateTime.tryParse(json['updatedAt'] as String? ?? '') ?? DateTime.now(),
      submittedAt:   json['submittedAt'] != null
          ? DateTime.tryParse(json['submittedAt'] as String)
          : null,
    );
  }
}
