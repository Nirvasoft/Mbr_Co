// lib/shared/models/notification_item.dart
// Hand-written model — maps real API /notifications response.
// API fields: id, subject, body, event, status ("READ"/"UNREAD"),
//             channel, metadata, readAt, createdAt

class NotificationItem {
  final String  id;
  final String  title;      // mapped from API 'subject'
  final String  body;
  final String  type;       // mapped from API 'event'
  final bool    isRead;     // derived: status == 'READ' || readAt != null
  final String  channel;
  final Map<String, dynamic>? metadata;
  final String? deepLink;   // from metadata['deep_link'] if present
  final DateTime createdAt;
  final DateTime? readAt;

  const NotificationItem({
    required this.id,
    required this.title,
    required this.body,
    required this.type,
    required this.isRead,
    required this.channel,
    this.metadata,
    this.deepLink,
    required this.createdAt,
    this.readAt,
  });

  factory NotificationItem.fromJson(Map<String, dynamic> json) {
    final meta     = json['metadata'] as Map<String, dynamic>?;
    final statusStr = json['status'] as String? ?? '';
    final readAt   = json['readAt'] != null
        ? DateTime.tryParse(json['readAt'] as String)
        : null;

    return NotificationItem(
      id:        json['id']      as String,
      title:     json['subject'] as String? ?? '',
      body:      json['body']    as String? ?? '',
      type:      json['event']   as String? ?? '',
      isRead:    statusStr.toUpperCase() == 'READ' || readAt != null,
      channel:   json['channel'] as String? ?? 'IN_APP',
      metadata:  meta,
      deepLink:  meta?['deep_link'] as String?,
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ?? DateTime.now(),
      readAt:    readAt,
    );
  }

  /// Returns a copy with [isRead] = true (used after marking read).
  NotificationItem copyWithRead() => NotificationItem(
        id:        id,
        title:     title,
        body:      body,
        type:      type,
        isRead:    true,
        channel:   channel,
        metadata:  metadata,
        deepLink:  deepLink,
        createdAt: createdAt,
        readAt:    readAt ?? DateTime.now(),
      );
}
