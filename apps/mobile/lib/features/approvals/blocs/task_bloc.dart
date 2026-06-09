import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';
import '../../../shared/models/task.dart';

// ─── Events ───────────────────────────────────────────────────

abstract class TaskEvent extends Equatable {
  const TaskEvent();
  @override List<Object?> get props => [];
}

class LoadTasks  extends TaskEvent { const LoadTasks(); }
class LoadTaskDetail extends TaskEvent {
  final String id;
  const LoadTaskDetail(this.id);
  @override List<Object?> get props => [id];
}
class PerformTaskAction extends TaskEvent {
  final String taskId;
  final TaskAction action;
  final String? remarks;
  const PerformTaskAction({required this.taskId, required this.action, this.remarks});
  @override List<Object?> get props => [taskId, action, remarks];
}

// ─── States ───────────────────────────────────────────────────

abstract class TaskState extends Equatable {
  const TaskState();
  @override List<Object?> get props => [];
}

class TaskInitial  extends TaskState { const TaskInitial(); }
class TaskLoading  extends TaskState { const TaskLoading(); }
class TasksLoaded  extends TaskState {
  final List<Task> tasks;
  const TasksLoaded(this.tasks);
  @override List<Object?> get props => [tasks];
}
class TaskDetailLoaded extends TaskState {
  final Task task;
  const TaskDetailLoaded(this.task);
  @override List<Object?> get props => [task];
}
class TaskActionSuccess extends TaskState { const TaskActionSuccess(); }
class TaskError extends TaskState {
  final String message;
  const TaskError(this.message);
  @override List<Object?> get props => [message];
}

// ─── BLoC ─────────────────────────────────────────────────────

class TaskBloc extends Bloc<TaskEvent, TaskState> {
  TaskBloc() : super(const TaskInitial()) {
    on<LoadTasks>(_onLoad);
    on<LoadTaskDetail>(_onDetail);
    on<PerformTaskAction>(_onAction);
  }

  final _client = ApiClient.instance;

  Future<void> _onLoad(LoadTasks event, Emitter<TaskState> emit) async {
    emit(const TaskLoading());
    try {
      final res = await _client.get<Map<String, dynamic>>(Endpoints.tasks);
      final rawData = res.data!['data'];
      final rawList = rawData is Map ? rawData['items'] : rawData;
      final items = (rawList as List? ?? [])
          .map((j) => Task.fromJson(j as Map<String, dynamic>))
          .toList();
      emit(TasksLoaded(items));
    } catch (e) { emit(TaskError(e.toString())); }
  }

  Future<void> _onDetail(LoadTaskDetail event, Emitter<TaskState> emit) async {
    emit(const TaskLoading());
    try {
      final res = await _client.get<Map<String, dynamic>>(Endpoints.taskById(event.id));
      emit(TaskDetailLoaded(Task.fromJson(res.data!['data'] as Map<String, dynamic>)));
    } catch (e) { emit(TaskError(e.toString())); }
  }

  Future<void> _onAction(PerformTaskAction event, Emitter<TaskState> emit) async {
    emit(const TaskLoading());
    try {
      final actionStr = switch (event.action) {
        TaskAction.approve          => 'approve',
        TaskAction.reject           => 'reject',
        TaskAction.reworkRequired   => 'rework',
      };
      await _client.post(
        Endpoints.taskAction(event.taskId, actionStr),
        data: {'remarks': event.remarks ?? ''},
      );
      emit(const TaskActionSuccess());
    } catch (e) { emit(TaskError(e.toString())); }
  }
}
