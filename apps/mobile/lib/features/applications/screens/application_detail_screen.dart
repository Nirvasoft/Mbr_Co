import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../blocs/application_bloc.dart';
import '../../../shared/models/application.dart';
import '../../../shared/widgets/status_badge.dart';

class ApplicationDetailScreen extends StatefulWidget {
  final String applicationId;
  const ApplicationDetailScreen({super.key, required this.applicationId});

  @override
  State<ApplicationDetailScreen> createState() => _ApplicationDetailScreenState();
}

class _ApplicationDetailScreenState extends State<ApplicationDetailScreen> {
  Application? _app; // local cache — survives BLoC state changes

  @override
  void initState() {
    super.initState();
    context.read<ApplicationBloc>().add(LoadApplicationDetail(widget.applicationId));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Application Detail')),
      body: BlocConsumer<ApplicationBloc, ApplicationState>(
        listenWhen: (_, state) => state is ApplicationDetailLoaded || state is ApplicationError,
        listener: (ctx, state) {
          if (state is ApplicationDetailLoaded) {
            setState(() => _app = state.application);
          }
        },
        buildWhen: (_, __) => true,
        builder: (ctx, state) {
          if (_app == null && state is ApplicationLoading) {
            return const Center(child: CircularProgressIndicator());
          }
          if (_app == null && state is ApplicationError) {
            return Center(child: Text(state.message));
          }
          if (_app == null) {
            return const Center(child: CircularProgressIndicator());
          }
          final app = _app!;
            return SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // ── Header card ───────────────────────────────────
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Text(
                                  app.applicationNo,
                                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                                  overflow: TextOverflow.visible,
                                  softWrap: true,
                                ),
                              ),
                              const SizedBox(width: 8),
                              StatusBadge(app.status.name.toUpperCase()),
                            ],
                          ),
                          const SizedBox(height: 12),
                          _InfoRow('COO Type',     app.cooType),
                          _InfoRow('Organisation', app.orgName),
                          if (app.submittedAt != null)
                            _InfoRow('Submitted', app.submittedAt!.toString().split(' ').first),
                          if (app.certificateNo != null)
                            _InfoRow('Certificate', app.certificateNo!),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),

                  // ── Form data preview ─────────────────────────────
                  if (app.formData != null) ...[
                    const Text('Application Details', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 12),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: app.formData!.entries
                              .where((e) => e.key != 'items') // show items separately
                              .take(12)
                              .map((e) {
                                final val = e.value;
                                String display;
                                if (val == null) {
                                  display = '—';
                                } else if (val is List) {
                                  display = '${val.length} item(s)';
                                } else if (val is Map) {
                                  display = val.entries.map((me) => '${me.key}: ${me.value}').join(', ');
                                } else {
                                  display = val.toString();
                                }
                                return _InfoRow(e.key, display);
                              })
                              .toList(),
                        ),
                      ),
                    ),
                  ],

                  // ── Action button ─────────────────────────────────
                  if (app.status == ApplicationStatus.draft) ...[
                    const SizedBox(height: 24),
                    ElevatedButton(
                      onPressed: () => ctx.read<ApplicationBloc>().add(SubmitApplication(app.id)),
                      child: const Text('Submit Application'),
                    ),
                  ],
                ],
              ),
            );
        },
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label, value;
  const _InfoRow(this.label, this.value);
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 120, child: Text(label, style: const TextStyle(fontSize: 12, color: Colors.grey))),
          Expanded(child: Text(value, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}
