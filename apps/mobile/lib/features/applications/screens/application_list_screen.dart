import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/application_bloc.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../../shared/models/application.dart';
import '../../../core/theme/app_theme.dart';

class ApplicationListScreen extends StatefulWidget {
  const ApplicationListScreen({super.key});

  @override
  State<ApplicationListScreen> createState() => _ApplicationListScreenState();
}

class _ApplicationListScreenState extends State<ApplicationListScreen> {
  String? _filter;
  final _filters      = [null, 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];
  final _filterLabels = ['All', 'Draft', 'Pending', 'Approved', 'Rejected'];

  // ── Local cache so navigating to detail doesn't wipe the list ──
  List<Application> _apps   = [];
  List<dynamic>     _drafts = [];
  bool _hasData  = false;
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    context.read<ApplicationBloc>().add(LoadApplications(statusFilter: _filter));
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<ApplicationBloc, ApplicationState>(
      // Only react to states that belong to the LIST
      listenWhen: (_, state) =>
          state is ApplicationsLoaded ||
          state is ApplicationLoading  ||
          state is ApplicationError,
      listener: (ctx, state) {
        if (state is ApplicationsLoaded) {
          setState(() {
            _apps     = state.applications;
            _drafts   = state.drafts;
            _hasData  = true;
            _isLoading = false;
          });
        } else if (state is ApplicationLoading) {
          setState(() => _isLoading = true);
        } else if (state is ApplicationError) {
          setState(() => _isLoading = false);
        }
      },
      // Build from local cache — never re-reads from BLoC state directly
      buildWhen: (_, __) => true,
      builder: (ctx, state) {
        return Scaffold(
          appBar: AppBar(
            title: const Text('Applications'),
            bottom: _isLoading
                ? const PreferredSize(
                    preferredSize: Size.fromHeight(2),
                    child: LinearProgressIndicator(),
                  )
                : null,
            actions: [
              IconButton(icon: const Icon(Icons.refresh), onPressed: _reload),
              IconButton(
                icon: const Icon(Icons.add),
                onPressed: () => context.push('/applications/new'),
              ),
            ],
          ),
          body: Column(
            children: [
              // ── Filter chips ──────────────────────────────────────
              SizedBox(
                height: 52,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  itemCount: _filters.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (ctx, i) => FilterChip(
                    label: Text(_filterLabels[i]),
                    selected: _filter == _filters[i],
                    onSelected: (_) {
                      setState(() => _filter = _filters[i]);
                      _reload();
                    },
                  ),
                ),
              ),

              // ── Content ───────────────────────────────────────────
              Expanded(child: _buildBody(ctx, state)),
            ],
          ),
        );
      },
    );
  }

  Widget _buildBody(BuildContext ctx, ApplicationState state) {
    // Show error only on initial load (no cached data yet)
    if (state is ApplicationError && !_hasData) {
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
            ElevatedButton(onPressed: _reload, child: const Text('Retry')),
          ],
        ),
      );
    }

    // Show spinner only on initial load
    if (_isLoading && !_hasData) {
      return const Center(child: CircularProgressIndicator());
    }

    // No data at all
    if (!_hasData || (_apps.isEmpty && _drafts.isEmpty)) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.folder_open, size: 48, color: Colors.grey),
            const SizedBox(height: 12),
            const Text('No applications found',
                style: TextStyle(color: Colors.grey)),
            const SizedBox(height: 12),
            TextButton(onPressed: _reload, child: const Text('Refresh')),
          ],
        ),
      );
    }

    // Show cached list (survives detail navigation)
    return RefreshIndicator(
      onRefresh: () async => _reload(),
      child: ListView(
        children: [
          if (_drafts.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Text('Offline Drafts (${_drafts.length})',
                  style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: Colors.grey)),
            ),
            ..._drafts.map((d) => _DraftTile(d)),
          ],
          if (_apps.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Text('Applications (${_apps.length})',
                  style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: Colors.grey)),
            ),
            ..._apps.map((a) => _AppTile(
                  a,
                  onTap: () => ctx.push('/applications/${a.id}'),
                )),
          ],
        ],
      ),
    );
  }
}

// ── Sub-widgets ─────────────────────────────────────────────────

class _AppTile extends StatelessWidget {
  final Application app;
  final VoidCallback onTap;
  const _AppTile(this.app, {required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: ListTile(
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        title: Text(app.applicationNo,
            style:
                const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(app.orgName,
                style: const TextStyle(fontSize: 12),
                overflow: TextOverflow.ellipsis),
            const SizedBox(height: 4),
            Row(children: [
              StatusBadge(app.status.name.toUpperCase()),
              const SizedBox(width: 8),
              Text(app.cooType,
                  style: const TextStyle(
                      fontSize: 11, color: Colors.grey)),
            ]),
          ],
        ),
        trailing: const Icon(Icons.chevron_right, color: Colors.grey),
        onTap: onTap,
      ),
    );
  }
}

class _DraftTile extends StatelessWidget {
  final dynamic draft;
  const _DraftTile(this.draft);

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      color: const Color(0xFF1C2537),
      child: ListTile(
        leading: const Icon(Icons.edit_note, color: AppTheme.warning),
        title: Text(draft.cooType,
            style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text('Last edited ${draft.lastModified}',
            style: const TextStyle(fontSize: 11, color: Colors.grey)),
        trailing: const Icon(Icons.chevron_right, color: Colors.grey),
        onTap: () => context.push('/applications/new', extra: draft.id),
      ),
    );
  }
}
