import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/certificate_bloc.dart';
import '../../../shared/models/certificate.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../../core/theme/app_theme.dart';

class CertificateListScreen extends StatefulWidget {
  const CertificateListScreen({super.key});

  @override
  State<CertificateListScreen> createState() => _CertificateListScreenState();
}

class _CertificateListScreenState extends State<CertificateListScreen> {
  final _searchCtrl = TextEditingController();

  // ── Local cache — survives BLoC state changes ──────────────────
  List<Certificate> _certs    = [];
  bool              _hasData  = false;
  bool              _isLoading = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  void _reload([String? query]) =>
      context.read<CertificateBloc>().add(LoadCertificates(query: query));

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<CertificateBloc, CertificateState>(
      listenWhen: (_, state) =>
          state is CertificatesLoaded ||
          state is CertificateLoading  ||
          state is CertificateError,
      listener: (ctx, state) {
        if (state is CertificatesLoaded) {
          setState(() {
            _certs     = state.certificates;
            _hasData   = true;
            _isLoading = false;
          });
        } else if (state is CertificateLoading) {
          setState(() => _isLoading = true);
        } else if (state is CertificateError) {
          setState(() => _isLoading = false);
        }
      },
      buildWhen: (_, __) => true,
      builder: (ctx, state) {
        return Scaffold(
          appBar: AppBar(
            title: const Text('Certificates'),
            bottom: _isLoading
                ? const PreferredSize(
                    preferredSize: Size.fromHeight(2),
                    child: LinearProgressIndicator(),
                  )
                : null,
            actions: [
              IconButton(
                  icon: const Icon(Icons.refresh), onPressed: () => _reload()),
              IconButton(
                  icon: const Icon(Icons.qr_code_scanner),
                  onPressed: () => context.push('/verify')),
            ],
          ),
          body: Column(
            children: [
              // ── Search ─────────────────────────────────────────────
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: TextField(
                  controller: _searchCtrl,
                  decoration: InputDecoration(
                    hintText: 'Search by certificate no...',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _searchCtrl.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.clear),
                            onPressed: () {
                              _searchCtrl.clear();
                              _reload();
                            })
                        : null,
                  ),
                  onSubmitted: (q) => _reload(q.isEmpty ? null : q),
                ),
              ),

              // ── List ───────────────────────────────────────────────
              Expanded(child: _buildBody(ctx, state)),
            ],
          ),
        );
      },
    );
  }

  Widget _buildBody(BuildContext ctx, CertificateState state) {
    // Initial load — no data yet
    if (!_hasData && _isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (!_hasData && state is CertificateError) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, size: 48, color: Colors.red),
            const SizedBox(height: 12),
            Text(state.message,
                style: const TextStyle(color: Colors.red),
                textAlign: TextAlign.center),
            const SizedBox(height: 12),
            ElevatedButton(
                onPressed: _reload, child: const Text('Retry')),
          ],
        ),
      );
    }

    if (!_hasData || _certs.isEmpty) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.verified_outlined, size: 48, color: Colors.grey),
            const SizedBox(height: 12),
            const Text('No certificates found',
                style: TextStyle(color: Colors.grey)),
            const SizedBox(height: 12),
            TextButton(onPressed: _reload, child: const Text('Refresh')),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: () async => _reload(),
      child: ListView.separated(
        padding: const EdgeInsets.symmetric(vertical: 8),
        itemCount: _certs.length,
        separatorBuilder: (_, __) =>
            const Divider(height: 1, indent: 16, endIndent: 16),
        itemBuilder: (ctx, i) {
          final cert = _certs[i];
          final statusColor =
              AppTheme.statusColor(cert.status.name.toUpperCase());
          return ListTile(
            contentPadding:
                const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            leading: Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: statusColor.withOpacity(0.15),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(Icons.verified_outlined,
                  color: statusColor, size: 22),
            ),
            title: Text(cert.certificateNo,
                style: const TextStyle(
                    fontWeight: FontWeight.w700, fontSize: 14)),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(cert.orgName,
                    style: const TextStyle(fontSize: 12),
                    overflow: TextOverflow.ellipsis),
                const SizedBox(height: 4),
                Row(children: [
                  StatusBadge(cert.status.name.toUpperCase()),
                  const SizedBox(width: 8),
                  Text(cert.cooType,
                      style: const TextStyle(
                          fontSize: 11, color: Colors.grey)),
                ]),
              ],
            ),
            isThreeLine: true,
            trailing: const Icon(Icons.chevron_right),
            onTap: () => ctx.push('/certificates/${cert.id}'),
          );
        },
      ),
    );
  }
}
