import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/verify_bloc.dart';
import '../../../core/theme/app_theme.dart';

class VerificationResultScreen extends StatelessWidget {
  const VerificationResultScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Verification Result'),
        actions: [
          TextButton(
            onPressed: () {
              context.read<VerifyBloc>().add(const VerifyReset());
              context.go('/verify');
            },
            child: const Text('Scan Again', style: TextStyle(color: Colors.white70)),
          ),
        ],
      ),
      body: BlocBuilder<VerifyBloc, VerifyState>(
        builder: (ctx, state) {
          if (state is VerifyLoading) return const Center(child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              CircularProgressIndicator(),
              SizedBox(height: 16),
              Text('Verifying certificate...', style: TextStyle(color: Colors.grey)),
            ],
          ));

          if (state is VerifySuccess)  return _ResultCard(state.result);
          if (state is VerifyNotFound) return _NotFoundCard(state.certificateNo);
          if (state is VerifyFailure)  return _ErrorCard(state.message);

          return const Center(child: Text('Scan a COO certificate QR code to verify.', style: TextStyle(color: Colors.grey)));
        },
      ),
    );
  }
}

class _ResultCard extends StatelessWidget {
  final Map<String, dynamic> data;
  const _ResultCard(this.data);

  @override
  Widget build(BuildContext context) {
    final status   = data['status'] as String? ?? 'UNKNOWN';
    final isValid  = status == 'VALID';
    final color    = isValid ? AppTheme.success : AppTheme.error;
    final icon     = isValid ? Icons.verified_outlined : Icons.cancel_outlined;
    final label    = isValid ? 'VALID' : status;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        children: [
          // ── Status hero ─────────────────────────────────────────
          Container(
            width: 120, height: 120,
            decoration: BoxDecoration(shape: BoxShape.circle, color: color.withOpacity(0.15)),
            child: Icon(icon, size: 64, color: color),
          ),
          const SizedBox(height: 16),
          Text(label, style: TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: color)),
          const SizedBox(height: 4),
          if (isValid)
            const Text('This certificate is genuine and valid', style: TextStyle(color: Colors.grey))
          else
            const Text('This certificate has been revoked', style: TextStyle(color: Colors.grey)),
          const SizedBox(height: 32),

          // ── Certificate details ─────────────────────────────────
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  _Row('Certificate No', data['certificateNo']?.toString() ?? '—'),
                  _Row('COO Type',       data['cooType']?.toString() ?? '—'),
                  _Row('Issued Date',    data['issuedDate']?.toString() ?? '—'),
                  if (data['exporter'] != null) ...[
                    const Divider(height: 20),
                    _Row('Exporter',     (data['exporter'] as Map)['name']?.toString() ?? '—'),
                    _Row('Country',      (data['exporter'] as Map)['country']?.toString() ?? '—'),
                    _Row('UEN',          (data['exporter'] as Map)['uen']?.toString() ?? '—'),
                  ],
                  if (!isValid && data['revokeReason'] != null) ...[
                    const Divider(height: 20),
                    _Row('Revoke Reason', data['revokeReason'].toString()),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _NotFoundCard extends StatelessWidget {
  final String certNo;
  const _NotFoundCard(this.certNo);

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        const Icon(Icons.search_off, size: 80, color: Colors.grey),
        const SizedBox(height: 16),
        const Text('Not Found', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Text('No certificate found for:\n$certNo', textAlign: TextAlign.center, style: const TextStyle(color: Colors.grey)),
      ]),
    ),
  );
}

class _ErrorCard extends StatelessWidget {
  final String message;
  const _ErrorCard(this.message);

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        const Icon(Icons.error_outline, size: 80, color: AppTheme.error),
        const SizedBox(height: 16),
        const Text('Verification Failed', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Text(message, textAlign: TextAlign.center, style: const TextStyle(color: Colors.grey)),
      ]),
    ),
  );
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
