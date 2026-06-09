import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:local_auth/local_auth.dart';
import '../repositories/auth_repository.dart';

// ─── Events ───────────────────────────────────────────────────

abstract class AuthEvent extends Equatable {
  const AuthEvent();
  @override List<Object?> get props => [];
}

class AuthStarted      extends AuthEvent { const AuthStarted(); }
class LoginSubmitted   extends AuthEvent {
  final String email, password;
  const LoginSubmitted({required this.email, required this.password});
  @override List<Object?> get props => [email, password];
}
class MfaSubmitted     extends AuthEvent {
  final String userId, code;
  const MfaSubmitted({required this.userId, required this.code});
  @override List<Object?> get props => [userId, code];
}
class BiometricLogin   extends AuthEvent { const BiometricLogin(); }
class LogoutRequested  extends AuthEvent { const LogoutRequested(); }

// ─── States ───────────────────────────────────────────────────

abstract class AuthState extends Equatable {
  const AuthState();
  @override List<Object?> get props => [];
}

class AuthInitial       extends AuthState { const AuthInitial(); }
class AuthLoading       extends AuthState { const AuthLoading(); }
class AuthAuthenticated extends AuthState {
  final Map<String, dynamic> user;
  const AuthAuthenticated(this.user);
  @override List<Object?> get props => [user];
}
class AuthMfaRequired   extends AuthState {
  final String userId;
  const AuthMfaRequired(this.userId);
  @override List<Object?> get props => [userId];
}
class AuthUnauthenticated extends AuthState { const AuthUnauthenticated(); }
class AuthFailure       extends AuthState {
  final String message;
  const AuthFailure(this.message);
  @override List<Object?> get props => [message];
}

// ─── BLoC ─────────────────────────────────────────────────────

class AuthBloc extends Bloc<AuthEvent, AuthState> {
  AuthBloc(this._repo) : super(const AuthInitial()) {
    on<AuthStarted>(_onStarted);
    on<LoginSubmitted>(_onLogin);
    on<MfaSubmitted>(_onMfa);
    on<BiometricLogin>(_onBiometric);
    on<LogoutRequested>(_onLogout);
  }

  final AuthRepository _repo;
  final _localAuth = LocalAuthentication();

  Future<void> _onStarted(AuthStarted event, Emitter<AuthState> emit) async {
    final valid = await _repo.hasValidSession();
    emit(valid ? const AuthAuthenticated({}) : const AuthUnauthenticated());
  }

  Future<void> _onLogin(LoginSubmitted event, Emitter<AuthState> emit) async {
    emit(const AuthLoading());
    try {
      final user = await _repo.login(email: event.email, password: event.password);
      // Check if MFA is required
      if (user['mfaRequired'] == true) {
        emit(AuthMfaRequired(user['id'] as String));
      } else {
        emit(AuthAuthenticated(user));
      }
    } catch (e) {
      emit(AuthFailure(_extractError(e)));
    }
  }

  Future<void> _onMfa(MfaSubmitted event, Emitter<AuthState> emit) async {
    emit(const AuthLoading());
    try {
      final user = await _repo.verifyMfa(userId: event.userId, code: event.code);
      emit(AuthAuthenticated(user));
    } catch (e) {
      emit(AuthFailure(_extractError(e)));
    }
  }

  Future<void> _onBiometric(BiometricLogin event, Emitter<AuthState> emit) async {
    try {
      final canAuth = await _localAuth.canCheckBiometrics;
      if (!canAuth) { emit(const AuthFailure('Biometrics not available')); return; }
      final authenticated = await _localAuth.authenticate(
        localizedReason: 'Unlock COO System',
        options: const AuthenticationOptions(biometricOnly: false),
      );
      if (authenticated) {
        final valid = await _repo.hasValidSession();
        emit(valid ? const AuthAuthenticated({}) : const AuthUnauthenticated());
      }
    } catch (e) {
      emit(AuthFailure(_extractError(e)));
    }
  }

  Future<void> _onLogout(LogoutRequested event, Emitter<AuthState> emit) async {
    await _repo.logout();
    emit(const AuthUnauthenticated());
  }

  String _extractError(Object e) {
    if (e is Exception) return e.toString().replaceAll('Exception: ', '');
    return 'An error occurred. Please try again.';
  }
}
