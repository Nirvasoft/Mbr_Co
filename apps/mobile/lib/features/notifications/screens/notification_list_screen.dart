import 'package:flutter/material.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';
import '../../../shared/models/notification_item.dart';
import 'package:timeago/timeago.dart' as timeago;

class NotificationListScreen extends StatefulWidget {
  const NotificationListScreen({super.key});

  @override
  State<NotificationListScreen> createState() => _NotificationListScreenState();
}

class _NotificationListScreenState extends State<NotificationListScreen> {
  final _client = ApiClient.instance;
  List<NotificationItem> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _client.get<Map<String, dynamic>>(Endpoints.notifications);
      final rawData = res.data!['data'];
      final rawList = rawData is Map ? rawData['items'] : rawData;
      final list = (rawList as List? ?? [])
          .map((j) => NotificationItem.fromJson(j as Map<String, dynamic>))
          .toList();
      setState(() { _items = list; _loading = false; });
    } catch (_) {
      setState(() => _loading = false);
    }
  }

  Future<void> _markRead(String id) async {
    try {
      await _client.patch(Endpoints.markNotifRead(id));
      setState(() {
        final idx = _items.indexWhere((n) => n.id == id);
        if (idx != -1) _items[idx] = _items[idx].copyWithRead();
      });
    } catch (_) {}
  }

  IconData _iconFor(String type) => switch (type.toUpperCase()) {
    'COO_ISSUED'    => Icons.verified_outlined,
    'COO_APPROVED'  => Icons.check_circle_outline,
    'COO_REJECTED'  => Icons.cancel_outlined,
    'PAYMENT'       => Icons.payment_outlined,
    'MEMBERSHIP'    => Icons.card_membership_outlined,
    'TASK_ASSIGNED' => Icons.assignment_outlined,
    _ => Icons.notifications_outlined,
  };

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(
            onPressed: _load,
            child: const Text('Refresh', style: TextStyle(color: Colors.white70)),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Center(child: Text('No notifications yet', style: TextStyle(color: Colors.grey)))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    itemCount: _items.length,
                    separatorBuilder: (_, __) => const Divider(height: 1, indent: 72),
                    itemBuilder: (ctx, i) {
                      final n = _items[i];
                      return ListTile(
                        leading: Container(
                          width: 44, height: 44,
                          decoration: BoxDecoration(
                            color: n.isRead
                                ? Colors.grey.withOpacity(0.12)
                                : const Color(0xFF4F72FA).withOpacity(0.15),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Icon(_iconFor(n.type),
                            color: n.isRead ? Colors.grey : const Color(0xFF4F72FA), size: 22),
                        ),
                        title: Text(n.title,
                          style: TextStyle(
                            fontWeight: n.isRead ? FontWeight.w500 : FontWeight.w700,
                            fontSize: 14,
                          )),
                        subtitle: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(n.body, style: const TextStyle(fontSize: 12, color: Colors.grey), maxLines: 2, overflow: TextOverflow.ellipsis),
                            const SizedBox(height: 2),
                            Text(timeago.format(n.createdAt), style: const TextStyle(fontSize: 11, color: Colors.grey)),
                          ],
                        ),
                        isThreeLine: true,
                        tileColor: n.isRead ? null : const Color(0xFF4F72FA).withOpacity(0.04),
                        onTap: () {
                          if (!n.isRead) _markRead(n.id);
                        },
                      );
                    },
                  ),
                ),
    );
  }
}
