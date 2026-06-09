import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/task_bloc.dart';
import '../../../shared/models/task.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../../core/theme/app_theme.dart';
import 'package:timeago/timeago.dart' as timeago;

class TaskQueueScreen extends StatefulWidget {
  const TaskQueueScreen({super.key});

  @override
  State<TaskQueueScreen> createState() => _TaskQueueScreenState();
}

class _TaskQueueScreenState extends State<TaskQueueScreen> {
  // ── Local cache — survives BLoC state changes (detail / action) ──
  List<Task> _tasks    = [];
  bool       _hasData  = false;
  bool       _isLoading = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() =>
      context.read<TaskBloc>().add(const LoadTasks());

  void _quickAction(BuildContext ctx, Task task, TaskAction action) async {
    String? remarks;
    if (action != TaskAction.approve) {
      remarks = await _showRemarksDialog(ctx);
      if (remarks == null) return;
    }
    ctx
        .read<TaskBloc>()
        .add(PerformTaskAction(taskId: task.id, action: action, remarks: remarks));
  }

  Future<String?> _showRemarksDialog(BuildContext ctx) => showDialog<String>(
        context: ctx,
        builder: (ctx) {
          final ctrl = TextEditingController();
          return AlertDialog(
            title: const Text('Add Remarks'),
            content: TextField(
              controller: ctrl,
              maxLines: 3,
              decoration: const InputDecoration(hintText: 'Enter reason…'),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: const Text('Cancel')),
              ElevatedButton(
                  onPressed: () => Navigator.pop(ctx, ctrl.text),
                  child: const Text('Confirm')),
            ],
          );
        },
      );

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<TaskBloc, TaskState>(
      listenWhen: (_, state) =>
          state is TasksLoaded ||
          state is TaskLoading  ||
          state is TaskError    ||
          state is TaskActionSuccess,
      listener: (ctx, state) {
        if (state is TasksLoaded) {
          setState(() {
            _tasks    = state.tasks;
            _hasData  = true;
            _isLoading = false;
          });
        } else if (state is TaskLoading) {
          setState(() => _isLoading = true);
        } else if (state is TaskError || state is TaskActionSuccess) {
          setState(() => _isLoading = false);
          if (state is TaskActionSuccess) {
            ScaffoldMessenger.of(ctx).showSnackBar(
                const SnackBar(content: Text('Action completed ✓')));
            _reload();
          }
          if (state is TaskError) {
            ScaffoldMessenger.of(ctx).showSnackBar(SnackBar(
                content: Text(state.message),
                backgroundColor: AppTheme.error));
          }
        }
      },
      buildWhen: (_, __) => true,
      builder: (ctx, _) {
        return Scaffold(
          appBar: AppBar(
            title: const Text('Task Queue'),
            bottom: _isLoading
                ? const PreferredSize(
                    preferredSize: Size.fromHeight(2),
                    child: LinearProgressIndicator(),
                  )
                : null,
            actions: [
              IconButton(icon: const Icon(Icons.refresh), onPressed: _reload),
            ],
          ),
          body: _buildBody(ctx),
        );
      },
    );
  }

  Widget _buildBody(BuildContext ctx) {
    if (!_hasData && _isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (!_hasData) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.task_outlined, size: 48, color: Colors.grey),
            const SizedBox(height: 12),
            const Text('No tasks found', style: TextStyle(color: Colors.grey)),
            const SizedBox(height: 12),
            TextButton(onPressed: _reload, child: const Text('Refresh')),
          ],
        ),
      );
    }

    if (_tasks.isEmpty) {
      return const Center(
        child: Text('No pending tasks 🎉', style: TextStyle(color: Colors.grey)),
      );
    }

    return RefreshIndicator(
      onRefresh: () async => _reload(),
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(vertical: 8),
        itemCount: _tasks.length,
        itemBuilder: (ctx, i) {
          final task = _tasks[i];
          return Dismissible(
            key: ValueKey(task.id),
            background: _SwipeHint(Icons.check, 'Approve', AppTheme.success,
                AlignmentDirectional.centerStart),
            secondaryBackground: _SwipeHint(Icons.close, 'Reject', AppTheme.error,
                AlignmentDirectional.centerEnd),
            confirmDismiss: (dir) async {
              _quickAction(
                  ctx,
                  task,
                  dir == DismissDirection.startToEnd
                      ? TaskAction.approve
                      : TaskAction.reject);
              return false;
            },
            child: Card(
              margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: ListTile(
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                title: Text(
                  '${task.stepName} — ${task.applicationNo}',
                  style: const TextStyle(
                      fontWeight: FontWeight.w700, fontSize: 14),
                ),
                subtitle: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(task.orgName,
                        style: const TextStyle(fontSize: 12),
                        overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 4),
                    Row(children: [
                      StatusBadge(task.priority),
                      const SizedBox(width: 8),
                      if (task.dueAt != null)
                        Text(
                          task.isSlaBreached
                              ? '⚠ SLA breached'
                              : 'Due ${timeago.format(task.dueAt!)}',
                          style: TextStyle(
                            fontSize: 11,
                            color: task.isSlaBreached
                                ? AppTheme.error
                                : Colors.grey,
                          ),
                        ),
                    ]),
                  ],
                ),
                isThreeLine: true,
                trailing: const Icon(Icons.chevron_right),
                onTap: () => ctx.push('/tasks/${task.id}'),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _SwipeHint extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final AlignmentGeometry alignment;
  const _SwipeHint(this.icon, this.label, this.color, this.alignment);

  @override
  Widget build(BuildContext context) => Container(
        color: color.withOpacity(0.15),
        alignment: alignment,
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: color),
            const SizedBox(width: 8),
            Text(label,
                style: TextStyle(
                    color: color, fontWeight: FontWeight.w700)),
          ],
        ),
      );
}
