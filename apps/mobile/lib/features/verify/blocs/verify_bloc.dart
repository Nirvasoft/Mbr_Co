import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/endpoints.dart';

// ─── Events ───────────────────────────────────────────────────

abstract class VerifyEvent extends Equatable {
  const VerifyEvent();
  @override List<Object?> get props => [];
}

class VerifyQrScanned extends VerifyEvent {
  final String qrData;
  const VerifyQrScanned(this.qrData);
  @override List<Object?> get props => [qrData];
}
class VerifyReset extends VerifyEvent { const VerifyReset(); }

// ─── States ───────────────────────────────────────────────────

abstract class VerifyState extends Equatable {
  const VerifyState();
  @override List<Object?> get props => [];
}

class VerifyInitial  extends VerifyState { const VerifyInitial(); }
class VerifyLoading  extends VerifyState { const VerifyLoading(); }
class VerifySuccess  extends VerifyState {
  final Map<String, dynamic> result;
  const VerifySuccess(this.result);
  @override List<Object?> get props => [result];
}
class VerifyFailure  extends VerifyState {
  final String message;
  const VerifyFailure(this.message);
  @override List<Object?> get props => [message];
}
class VerifyNotFound extends VerifyState {
  final String certificateNo;
  const VerifyNotFound(this.certificateNo);
  @override List<Object?> get props => [certificateNo];
}

// ─── BLoC ─────────────────────────────────────────────────────

class VerifyBloc extends Bloc<VerifyEvent, VerifyState> {
  VerifyBloc() : super(const VerifyInitial()) {
    on<VerifyQrScanned>(_onScan);
    on<VerifyReset>((_, emit) => emit(const VerifyInitial()));
  }

  final _client = ApiClient.instance;

  Future<void> _onScan(VerifyQrScanned event, Emitter<VerifyState> emit) async {
    emit(const VerifyLoading());
    try {
      // QR data may be a URL containing the cert no, or just the cert no itself
      final certNo = _extractCertNo(event.qrData);
      final res = await _client.get<Map<String, dynamic>>(Endpoints.verifyCertificate(certNo));
      final data = res.data!['data'] as Map<String, dynamic>;
      final status = data['status'] as String? ?? 'NOT_FOUND';
      if (status == 'NOT_FOUND') {
        emit(VerifyNotFound(certNo));
      } else {
        emit(VerifySuccess(data));
      }
    } catch (e) {
      emit(VerifyFailure(e.toString()));
    }
  }

  /// Extract certificate number from QR data (URL or plain).
  String _extractCertNo(String raw) {
    final uri = Uri.tryParse(raw);
    if (uri != null && uri.pathSegments.isNotEmpty) {
      // e.g. https://coo.example.com/verify/SG-2024-001234
      return uri.pathSegments.last;
    }
    return raw.trim();
  }
}
