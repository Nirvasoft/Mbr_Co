import 'dart:async';

/// Fired by [AuthInterceptor] when both access-token AND refresh-token are
/// invalid/expired.  The app listens to this stream and forces a logout.
class AuthFailureNotifier {
  AuthFailureNotifier._();
  static final AuthFailureNotifier instance = AuthFailureNotifier._();

  final _controller = StreamController<void>.broadcast();

  Stream<void> get onAuthFailed => _controller.stream;

  void notify() {
    if (!_controller.isClosed) _controller.add(null);
  }

  void dispose() => _controller.close();
}
