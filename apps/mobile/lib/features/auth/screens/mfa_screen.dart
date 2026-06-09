import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/auth_bloc.dart';
import '../../../core/theme/app_theme.dart';

class MfaScreen extends StatefulWidget {
  final String userId;
  const MfaScreen({super.key, required this.userId});

  @override
  State<MfaScreen> createState() => _MfaScreenState();
}

class _MfaScreenState extends State<MfaScreen> {
  final List<TextEditingController> _controllers = List.generate(6, (_) => TextEditingController());
  final List<FocusNode>             _focusNodes  = List.generate(6, (_) => FocusNode());

  String get _otp => _controllers.map((c) => c.text).join();

  void _submit() {
    if (_otp.length != 6) return;
    context.read<AuthBloc>().add(MfaSubmitted(userId: widget.userId, code: _otp));
  }

  void _onChanged(int index, String value) {
    if (value.length == 1 && index < 5) _focusNodes[index + 1].requestFocus();
    if (value.isEmpty  && index > 0) _focusNodes[index - 1].requestFocus();
    if (_otp.length == 6) _submit();
  }

  @override
  void dispose() {
    for (final c in _controllers) c.dispose();
    for (final f in _focusNodes)  f.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<AuthBloc, AuthState>(
      listener: (ctx, state) {
        if (state is AuthAuthenticated) ctx.go('/dashboard');
        if (state is AuthFailure) {
          ScaffoldMessenger.of(ctx).showSnackBar(
            SnackBar(content: Text(state.message), backgroundColor: AppTheme.error),
          );
          for (final c in _controllers) c.clear();
          _focusNodes.first.requestFocus();
        }
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Two-Factor Authentication')),
        body: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 40),
          child: Column(
            children: [
              const Icon(Icons.shield_outlined, size: 72, color: AppTheme.primary),
              const SizedBox(height: 24),
              const Text('Enter verification code', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Text('Enter the 6-digit code from your authenticator app.',
                  style: TextStyle(color: Colors.grey.shade500), textAlign: TextAlign.center),
              const SizedBox(height: 40),

              // ── OTP boxes ──────────────────────────────────────────
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: List.generate(6, (i) => SizedBox(
                  width: 48, height: 56,
                  child: TextFormField(
                    controller: _controllers[i],
                    focusNode:  _focusNodes[i],
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.center,
                    maxLength: 1,
                    style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
                    decoration: InputDecoration(
                      counterText: '',
                      contentPadding: EdgeInsets.zero,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    onChanged: (v) => _onChanged(i, v),
                  ),
                )),
              ),
              const SizedBox(height: 36),

              BlocBuilder<AuthBloc, AuthState>(
                builder: (ctx, state) => ElevatedButton(
                  onPressed: state is AuthLoading ? null : _submit,
                  child: state is AuthLoading
                      ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Text('Verify'),
                ),
              ),
              const SizedBox(height: 16),
              TextButton(
                onPressed: () => context.go('/login'),
                child: const Text('← Back to login'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
