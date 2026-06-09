import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';
import '../../../shared/models/certificate.dart';
import 'package:path_provider/path_provider.dart';
import 'package:open_file/open_file.dart';

// ─── Events ───────────────────────────────────────────────────

abstract class CertificateEvent extends Equatable {
  const CertificateEvent();
  @override List<Object?> get props => [];
}

class LoadCertificates extends CertificateEvent {
  final String? query;
  const LoadCertificates({this.query});
  @override List<Object?> get props => [query];
}
class LoadCertificateDetail extends CertificateEvent {
  final String id;
  const LoadCertificateDetail(this.id);
  @override List<Object?> get props => [id];
}
class DownloadCertificatePdf extends CertificateEvent {
  final String id;
  final String certificateNo;
  const DownloadCertificatePdf({required this.id, required this.certificateNo});
  @override List<Object?> get props => [id, certificateNo];
}

// ─── States ───────────────────────────────────────────────────

abstract class CertificateState extends Equatable {
  const CertificateState();
  @override List<Object?> get props => [];
}

class CertificateInitial  extends CertificateState { const CertificateInitial(); }
class CertificateLoading  extends CertificateState { const CertificateLoading(); }
class CertificatesLoaded  extends CertificateState {
  final List<Certificate> certificates;
  const CertificatesLoaded(this.certificates);
  @override List<Object?> get props => [certificates];
}
class CertificateDetailLoaded extends CertificateState {
  final Certificate certificate;
  const CertificateDetailLoaded(this.certificate);
  @override List<Object?> get props => [certificate];
}
class CertificatePdfReady extends CertificateState {
  final String filePath;
  const CertificatePdfReady(this.filePath);
  @override List<Object?> get props => [filePath];
}
class CertificateError extends CertificateState {
  final String message;
  const CertificateError(this.message);
  @override List<Object?> get props => [message];
}

// ─── BLoC ─────────────────────────────────────────────────────

class CertificateBloc extends Bloc<CertificateEvent, CertificateState> {
  CertificateBloc() : super(const CertificateInitial()) {
    on<LoadCertificates>(_onLoad);
    on<LoadCertificateDetail>(_onDetail);
    on<DownloadCertificatePdf>(_onDownload);
  }

  final _client = ApiClient.instance;

  Future<void> _onLoad(LoadCertificates event, Emitter<CertificateState> emit) async {
    emit(const CertificateLoading());
    try {
      final res = await _client.get<Map<String, dynamic>>(
        Endpoints.certificates,
        queryParameters: event.query != null ? {'search': event.query} : null,
      );
      final rawData = res.data!['data'];
      final rawList = rawData is Map ? rawData['items'] : rawData;
      final items = (rawList as List? ?? [])
          .map((j) => Certificate.fromJson(j as Map<String, dynamic>))
          .toList();
      emit(CertificatesLoaded(items));
    } catch (e) { emit(CertificateError(e.toString())); }
  }

  Future<void> _onDetail(LoadCertificateDetail event, Emitter<CertificateState> emit) async {
    emit(const CertificateLoading());
    try {
      final res = await _client.get<Map<String, dynamic>>(Endpoints.certificateById(event.id));
      emit(CertificateDetailLoaded(Certificate.fromJson(res.data!['data'] as Map<String, dynamic>)));
    } catch (e) { emit(CertificateError(e.toString())); }
  }

  Future<void> _onDownload(DownloadCertificatePdf event, Emitter<CertificateState> emit) async {
    emit(const CertificateLoading());
    try {
      final dir = await getApplicationDocumentsDirectory();
      final path = '${dir.path}/${event.certificateNo}.pdf';
      await _client.dio.download(Endpoints.certificatePdf(event.id), path);
      await OpenFile.open(path);
      emit(CertificatePdfReady(path));
    } catch (e) { emit(CertificateError(e.toString())); }
  }
}
