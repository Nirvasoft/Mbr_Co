// lib/shared/models/task.dart
// Hand-written model — maps real API response from /tasks/my-queue

enum TaskStatus { pending, inProgress, completed, delegated, escalated;
  static TaskStatus fromApi(String? v) => switch (v?.toUpperCase()) {
    'PENDING'     => TaskStatus.pending,
    'IN_PROGRESS' => TaskStatus.inProgress,
    'COMPLETED'   => TaskStatus.completed,
    'DELEGATED'   => TaskStatus.delegated,
    'ESCALATED'   => TaskStatus.escalated,
    _             => TaskStatus.pending,
  };
}

enum TaskAction { approve, reject, reworkRequired }

class Task {
  final String  id;
  final String  stepName;
  final String  stepKey;
  final String  stepType;
  final TaskStatus status;
  final String  priority;
  final String  applicationId;
  final String  applicationNo;
  final String  orgName;
  final String  cooType;
  final String? assigneeId;
  final DateTime? dueAt;
  final bool    isSlaBreached;
  final List<String> availableActions;
  final DateTime createdAt;

  const Task({
    required this.id,
    required this.stepName,
    required this.stepKey,
    required this.stepType,
    required this.status,
    required this.priority,
    required this.applicationId,
    required this.applicationNo,
    required this.orgName,
    required this.cooType,
    this.assigneeId,
    this.dueAt,
    required this.isSlaBreached,
    required this.availableActions,
    required this.createdAt,
  });

  factory Task.fromJson(Map<String, dynamic> json) {
    return Task(
      id:               json['id'] as String,
      stepName:         json['stepName'] as String? ?? '',
      stepKey:          json['stepKey']  as String? ?? '',
      stepType:         json['stepType'] as String? ?? '',
      status:           TaskStatus.fromApi(json['status'] as String?),
      priority:         json['priority'] as String? ?? 'NORMAL',
      applicationId:    json['applicationId'] as String? ?? '',
      applicationNo:    json['applicationNo'] as String? ?? '',
      orgName:          json['orgName'] as String? ?? '',
      cooType:          json['cooType'] as String? ?? '',
      assigneeId:       json['assigneeId'] as String?,
      dueAt:            json['dueAt'] != null
          ? DateTime.tryParse(json['dueAt'] as String)
          : null,
      isSlaBreached:    json['isSlaBreached'] as bool? ?? false,
      availableActions: (json['availableActions'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .toList() ??
          [],
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}
