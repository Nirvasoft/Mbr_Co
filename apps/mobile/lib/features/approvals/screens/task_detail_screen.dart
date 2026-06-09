import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/task_bloc.dart';
import '../../../shared/models/task.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../../core/theme/app_theme.dart';

class TaskDetailScreen extends StatefulWidget {
  final String taskId;
  const TaskDetailScreen({super.key, required this.taskId});

  @override
  State<TaskDetailScreen> createState() => _TaskDetailScreenState();
}

class _TaskDetailScreenState extends State<TaskDetailScreen> {
  Task? _task; // local cache

  @override
  void initState() {
    super.initState();
    context.read<TaskBloc>().add(LoadTaskDetail(widget.taskId));
  }

  Future<void> _performAction(BuildContext ctx, Task task, TaskAction action) async {
    String? remarks;
    if (action != TaskAction.approve) {
      final ctrl = TextEditingController();
      remarks = await showDialog<String>(
        context: ctx,
        builder: (dctx) => AlertDialog(
          title: Text(action == TaskAction.reject ? 'Reject Application' : 'Request Rework'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(action == TaskAction.reject ? 'Provide a reason for rejection.' : 'Describe what changes are needed.'),
            const SizedBox(height: 12),
            TextField(controller: ctrl, maxLines: 4, decoration: const InputDecoration(labelText: 'Remarks *')),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () => Navigator.pop(dctx, ctrl.text),
              style: ElevatedButton.styleFrom(
                backgroundColor: action == TaskAction.reject ? AppTheme.error : AppTheme.warning),
              child: const Text('Confirm'),
            ),
          ],
        ),
      );
      if (remarks == null || remarks.isEmpty) return;
    }
    ctx.read<TaskBloc>().add(PerformTaskAction(taskId: task.id, action: action, remarks: remarks));
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<TaskBloc, TaskState>(
      listenWhen: (_, state) =>
          state is TaskDetailLoaded ||
          state is TaskActionSuccess ||
          state is TaskError,
      listener: (ctx, state) {
        if (state is TaskDetailLoaded) {
          setState(() => _task = state.task);
        }
        if (state is TaskActionSuccess) {
          ScaffoldMessenger.of(ctx).showSnackBar(const SnackBar(content: Text('Action completed successfully')));
          ctx.go('/tasks');
        }
        if (state is TaskError) {
          ScaffoldMessenger.of(ctx).showSnackBar(SnackBar(content: Text(state.message), backgroundColor: AppTheme.error));
        }
      },
      buildWhen: (_, __) => true,
      builder: (ctx, state) {
        if (_task == null && state is TaskLoading) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (_task == null) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        final task = _task!;
          return Scaffold(
            appBar: AppBar(
              title: const Text('Task Review'),
              actions: [
                IconButton(icon: const Icon(Icons.open_in_new), onPressed: () => ctx.push('/applications/${task.applicationId}')),
              ],
            ),
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // ── Task meta card ──────────────────────────────────
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(children: [
                        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                          Expanded(child: Text(task.stepName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
                          StatusBadge(task.status.name.toUpperCase()),
                        ]),
                        const Divider(height: 24),
                        _Row('Application', task.applicationNo),
                        _Row('Organisation', task.orgName),
                        _Row('COO Type', task.cooType),
                        _Row('Step', task.stepName),
                        _Row('Due', task.dueAt != null ? task.dueAt!.toString().split(' ').first : 'N/A'),
                      ]),
                    ),
                  ),
                  const SizedBox(height: 24),

                  // ── Action buttons ──────────────────────────────────
                  const Text('Decision', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        icon: const Icon(Icons.check),
                        label: const Text('Approve'),
                        style: ElevatedButton.styleFrom(backgroundColor: AppTheme.success),
                        onPressed: () => _performAction(ctx, task, TaskAction.approve),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton.icon(
                        icon: const Icon(Icons.close),
                        label: const Text('Reject'),
                        style: ElevatedButton.styleFrom(backgroundColor: AppTheme.error),
                        onPressed: () => _performAction(ctx, task, TaskAction.reject),
                      ),
                    ),
                  ]),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      icon: const Icon(Icons.edit_note),
                      label: const Text('Request Rework'),
                      onPressed: () => _performAction(ctx, task, TaskAction.reworkRequired),
                    ),
                  ),
                ],
              ),
            ),
          );
      },
    );
  }
}

class _Row extends StatelessWidget {
  final String label, value;
  const _Row(this.label, this.value);
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(children: [
      SizedBox(width: 110, child: Text(label, style: const TextStyle(fontSize: 12, color: Colors.grey))),
      Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13))),
    ]),
  );
}
