import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:share_plus/share_plus.dart';
import '../blocs/certificate_bloc.dart';
import '../../../shared/models/certificate.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../../shared/widgets/pdf_viewer_widget.dart';
import '../../../core/theme/app_theme.dart';

class CertificateDetailScreen extends StatefulWidget {
  final String certificateId;
  const CertificateDetailScreen({super.key, required this.certificateId});

  @override
  State<CertificateDetailScreen> createState() => _CertificateDetailScreenState();
}

class _CertificateDetailScreenState extends State<CertificateDetailScreen> {
  String?      _localPdfPath;
  Certificate? _cert; // local cache — survives BLoC state changes

  @override
  void initState() {
    super.initState();
    context.read<CertificateBloc>().add(LoadCertificateDetail(widget.certificateId));
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<CertificateBloc, CertificateState>(
      listenWhen: (_, state) =>
          state is CertificateDetailLoaded ||
          state is CertificatePdfReady     ||
          state is CertificateError,
      listener: (ctx, state) {
        if (state is CertificateDetailLoaded) {
          setState(() => _cert = state.certificate);
        }
        if (state is CertificatePdfReady) {
          setState(() => _localPdfPath = state.filePath);
        }
        if (state is CertificateError) {
          ScaffoldMessenger.of(ctx).showSnackBar(
              SnackBar(content: Text(state.message), backgroundColor: AppTheme.error));
        }
      },
      buildWhen: (_, __) => true,
      builder: (ctx, state) {
        if (_cert == null) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        final cert = _cert!;
        return Scaffold(
          appBar: AppBar(
            title: Text(cert.certificateNo.isEmpty ? 'Certificate' : cert.certificateNo),
            actions: [
              if (_localPdfPath != null)
                IconButton(
                  icon: const Icon(Icons.share_outlined),
                  onPressed: () => Share.shareXFiles(
                      [XFile(_localPdfPath!)],
                      text: 'COO Certificate ${cert.certificateNo}'),
                ),
            ],
          ),
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // ── Status header ────────────────────────────────
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(cert.certificateNo,
                                  style: const TextStyle(
                                      fontSize: 18, fontWeight: FontWeight.w800)),
                            ),
                            StatusBadge(cert.isRevoked
                                ? 'REVOKED'
                                : cert.status.name.toUpperCase()),
                          ],
                        ),
                        const Divider(height: 20),
                        _Row('COO Type',     cert.cooType),
                        _Row('Organisation', cert.orgName),
                        _Row('Issued',       cert.issuedAt?.toString().split(' ').first ?? 'N/A'),
                        _Row('Valid From',   cert.validFrom?.toString().split(' ').first ?? 'N/A'),
                        if (cert.validTo != null)
                          _Row('Valid To', cert.validTo!.toString().split(' ').first),
                        if (cert.isRevoked && cert.revokeReason != null)
                          _Row('Revoke Reason', cert.revokeReason!),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),

                // ── PDF viewer ───────────────────────────────────
                if (_localPdfPath != null) ...[
                  const Text('Certificate Document',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  SizedBox(height: 500, child: PdfViewerWidget(filePath: _localPdfPath!)),
                ],

                const SizedBox(height: 24),
                ElevatedButton.icon(
                  icon: state is CertificateLoading
                      ? const SizedBox(
                          width: 18, height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.download_outlined),
                  label: Text(_localPdfPath == null ? 'Download PDF' : 'Re-download PDF'),
                  onPressed: state is CertificateLoading
                      ? null
                      : () => ctx.read<CertificateBloc>().add(DownloadCertificatePdf(
                            id: cert.id,
                            certificateNo: cert.certificateNo,
                          )),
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
          SizedBox(
              width: 110,
              child: Text(label,
                  style: const TextStyle(fontSize: 12, color: Colors.grey))),
          Expanded(
              child: Text(value,
                  style: const TextStyle(
                      fontWeight: FontWeight.w600, fontSize: 13))),
        ]),
      );
}
