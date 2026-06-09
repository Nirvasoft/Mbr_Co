import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';
import '../../../shared/models/application.dart';
import '../../../core/storage/local_db.dart';
import 'package:uuid/uuid.dart';
import 'dart:convert';

// ─── Events ───────────────────────────────────────────────────

abstract class ApplicationEvent extends Equatable {
  const ApplicationEvent();
  @override List<Object?> get props => [];
}

class LoadApplications  extends ApplicationEvent {
  final String? statusFilter;
  const LoadApplications({this.statusFilter});
  @override List<Object?> get props => [statusFilter];
}
class LoadApplicationDetail extends ApplicationEvent {
  final String id;
  const LoadApplicationDetail(this.id);
  @override List<Object?> get props => [id];
}
class SaveDraft extends ApplicationEvent {
  final String templateId;
  final String cooType;
  final Map<String, dynamic> formData;
  final String? existingDraftId;
  const SaveDraft({required this.templateId, required this.cooType, required this.formData, this.existingDraftId});
  @override List<Object?> get props => [templateId, cooType, formData, existingDraftId];
}
class SubmitApplication extends ApplicationEvent {
  final String applicationId;
  const SubmitApplication(this.applicationId);
  @override List<Object?> get props => [applicationId];
}
class LoadDrafts extends ApplicationEvent { const LoadDrafts(); }

// ─── States ───────────────────────────────────────────────────

abstract class ApplicationState extends Equatable {
  const ApplicationState();
  @override List<Object?> get props => [];
}

class ApplicationInitial  extends ApplicationState { const ApplicationInitial(); }
class ApplicationLoading  extends ApplicationState { const ApplicationLoading(); }
class ApplicationsLoaded  extends ApplicationState {
  final List<Application> applications;
  final List<LocalDraft>  drafts;
  const ApplicationsLoaded({required this.applications, required this.drafts});
  @override List<Object?> get props => [applications, drafts];
}
class ApplicationDetailLoaded extends ApplicationState {
  final Application application;
  const ApplicationDetailLoaded(this.application);
  @override List<Object?> get props => [application];
}
class DraftSaved     extends ApplicationState {
  final String draftId;
  const DraftSaved(this.draftId);
  @override List<Object?> get props => [draftId];
}
class ApplicationSubmitted extends ApplicationState { const ApplicationSubmitted(); }
class ApplicationError extends ApplicationState {
  final String message;
  const ApplicationError(this.message);
  @override List<Object?> get props => [message];
}

// ─── BLoC ─────────────────────────────────────────────────────

class ApplicationBloc extends Bloc<ApplicationEvent, ApplicationState> {
  ApplicationBloc(this._db) : super(const ApplicationInitial()) {
    on<LoadApplications>(_onLoadList);
    on<LoadApplicationDetail>(_onLoadDetail);
    on<SaveDraft>(_onSaveDraft);
    on<SubmitApplication>(_onSubmit);
    on<LoadDrafts>(_onLoadDrafts);
  }

  final LocalDatabase _db;
  final _client = ApiClient.instance;

  Future<void> _onLoadList(LoadApplications event, Emitter<ApplicationState> emit) async {
    emit(const ApplicationLoading());
    try {
      final [remoteRes, drafts] = await Future.wait([
        _client.get<Map<String, dynamic>>(
          Endpoints.applications,
          queryParameters: event.statusFilter != null ? {'status': event.statusFilter} : null,
        ),
        _db.getAllDrafts(),
      ]);
      final rawList = (remoteRes as dynamic).data['data'];
      final items = (rawList is List ? rawList : <dynamic>[])
          .map((j) => Application.fromJson(j as Map<String, dynamic>))
          .toList();
      emit(ApplicationsLoaded(applications: items, drafts: drafts as List<LocalDraft>));
    } catch (e) {
      emit(ApplicationError(e.toString()));
    }
  }

  Future<void> _onLoadDetail(LoadApplicationDetail event, Emitter<ApplicationState> emit) async {
    emit(const ApplicationLoading());
    try {
      final res = await _client.get<Map<String, dynamic>>(Endpoints.applicationById(event.id));
      emit(ApplicationDetailLoaded(Application.fromJson(res.data!['data'] as Map<String, dynamic>)));
    } catch (e) {
      emit(ApplicationError(e.toString()));
    }
  }

  Future<void> _onSaveDraft(SaveDraft event, Emitter<ApplicationState> emit) async {
    final id = event.existingDraftId ?? const Uuid().v4();
    await _db.upsertDraft(LocalDraftsCompanion.insert(
      id:           id,
      templateId:   event.templateId,
      cooType:      event.cooType,
      formDataJson: jsonEncode(event.formData),
      lastModified: DateTime.now(),
      createdAt:    DateTime.now(),
    ));
    emit(DraftSaved(id));
  }

  Future<void> _onSubmit(SubmitApplication event, Emitter<ApplicationState> emit) async {
    emit(const ApplicationLoading());
    try {
      await _client.post(Endpoints.submitApplication(event.applicationId));
      emit(const ApplicationSubmitted());
    } catch (e) {
      emit(ApplicationError(e.toString()));
    }
  }

  Future<void> _onLoadDrafts(LoadDrafts event, Emitter<ApplicationState> emit) async {
    final drafts = await _db.getAllDrafts();
    emit(ApplicationsLoaded(applications: const [], drafts: drafts));
  }
}
