import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';

import 'core/api/auth_failure_notifier.dart';
import 'core/storage/local_db.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/blocs/auth_bloc.dart';
import 'features/auth/repositories/auth_repository.dart';
import 'features/auth/screens/login_screen.dart';
import 'features/auth/screens/mfa_screen.dart';
import 'features/applications/blocs/application_bloc.dart';
import 'features/applications/screens/application_list_screen.dart';
import 'features/applications/screens/application_detail_screen.dart';
import 'features/applications/screens/application_form_screen.dart';
import 'features/approvals/blocs/task_bloc.dart';
import 'features/approvals/screens/task_queue_screen.dart';
import 'features/approvals/screens/task_detail_screen.dart';
import 'features/certificates/blocs/certificate_bloc.dart';
import 'features/certificates/screens/certificate_list_screen.dart';
import 'features/certificates/screens/certificate_detail_screen.dart';
import 'features/verify/blocs/verify_bloc.dart';
import 'features/verify/screens/qr_scan_screen.dart';
import 'features/verify/screens/verification_result_screen.dart';
import 'features/notifications/screens/notification_list_screen.dart';
import 'features/notifications/services/push_notification_service.dart';

// Generated localizations (created by flutter gen-l10n)
// import 'package:flutter_gen/gen_l10n/app_localizations.dart';

class CooApp extends StatefulWidget {
  const CooApp({super.key});

  @override
  State<CooApp> createState() => _CooAppState();
}

class _CooAppState extends State<CooApp> {
  late final LocalDatabase _db;
  late final GoRouter _router;

  @override
  void initState() {
    super.initState();
    _db = LocalDatabase();

    _router = GoRouter(
      initialLocation: '/login',
      redirect: _authGuard,
      routes: _routes,
    );

    // Give the push service a reference to the router for deep-link navigation
    PushNotificationService.instance.setRouter(_router);

    // ── Global auth failure → force logout ──────────────────
    // When both access+refresh tokens are invalid, auto-redirect to login.
    AuthFailureNotifier.instance.onAuthFailed.listen((_) {
      // Use addPostFrameCallback so we don't dispatch during build
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          // Fire logout so AuthBloc emits AuthUnauthenticated
          // which the auth guard will redirect to /login
          final bloc = _router.configuration.navigatorKey.currentContext
              ?.read<AuthBloc>();
          bloc?.add(const LogoutRequested());
        }
      });
    });
  }

  @override
  void dispose() {
    _db.close();
    super.dispose();
  }

  // ── Auth guard ───────────────────────────────────────────────
  String? _authGuard(BuildContext ctx, GoRouterState state) {
    // Pages that don't require auth
    final publicPaths = ['/login', '/mfa', '/verify', '/verify/result'];
    if (publicPaths.any((p) => state.matchedLocation.startsWith(p))) return null;

    // Check auth bloc state
    final authBloc = ctx.read<AuthBloc>();
    if (authBloc.state is AuthUnauthenticated || authBloc.state is AuthInitial) {
      return '/login';
    }
    return null;
  }

  // ── Routes ──────────────────────────────────────────────────
  List<RouteBase> get _routes => [
    GoRoute(path: '/login',  builder: (_, __) => const LoginScreen()),
    GoRoute(path: '/mfa',
      builder: (_, state) => MfaScreen(userId: state.extra as String? ?? ''),
    ),

    // ── Shell route with bottom nav ──────────────────────────
    ShellRoute(
      builder: (ctx, state, child) => _AppShell(child: child),
      routes: [
        GoRoute(path: '/dashboard',         builder: (_, __) => const _DashboardScreen()),
        GoRoute(path: '/applications',      builder: (_, __) => const ApplicationListScreen()),
        GoRoute(path: '/applications/new',
          builder: (_, s) => ApplicationFormScreen(draftId: s.extra as String?)),
        GoRoute(path: '/applications/:id',
          builder: (_, s) => ApplicationDetailScreen(applicationId: s.pathParameters['id']!)),
        GoRoute(path: '/tasks',             builder: (_, __) => const TaskQueueScreen()),
        GoRoute(path: '/tasks/:id',
          builder: (_, s) => TaskDetailScreen(taskId: s.pathParameters['id']!)),
        GoRoute(path: '/certificates',      builder: (_, __) => const CertificateListScreen()),
        GoRoute(path: '/certificates/:id',
          builder: (_, s) => CertificateDetailScreen(certificateId: s.pathParameters['id']!)),
        GoRoute(path: '/notifications',     builder: (_, __) => const NotificationListScreen()),
      ],
    ),

    // ── Public QR verify flow (no auth required) ─────────────
    GoRoute(path: '/verify',        builder: (_, __) => const QrScanScreen()),
    GoRoute(path: '/verify/result', builder: (_, __) => const VerificationResultScreen()),
  ];

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => AuthBloc(AuthRepository())..add(const AuthStarted())),
        BlocProvider(create: (_) => ApplicationBloc(_db)),
        BlocProvider(create: (_) => TaskBloc()),
        BlocProvider(create: (_) => CertificateBloc()),
        BlocProvider(create: (_) => VerifyBloc()),
      ],
      child: MaterialApp.router(
        title: 'COO System',
        debugShowCheckedModeBanner: false,
        theme:      AppTheme.light,
        darkTheme:  AppTheme.dark,
        themeMode:  ThemeMode.dark,
        routerConfig: _router,
        localizationsDelegates: const [
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
          // AppLocalizations.delegate,  // Uncomment after flutter gen-l10n
        ],
        supportedLocales: const [
          Locale('en'),
          Locale('zh'),
          Locale('ms'),
        ],
      ),
    );
  }
}

// ── Bottom navigation shell ────────────────────────────────────

class _AppShell extends StatelessWidget {
  final Widget child;
  const _AppShell({required this.child});

  static const _tabs = [
    (path: '/dashboard',   icon: Icons.home_outlined,         activeIcon: Icons.home,            label: 'Home'),
    (path: '/applications',icon: Icons.folder_outlined,        activeIcon: Icons.folder,          label: 'Applications'),
    (path: '/tasks',       icon: Icons.task_outlined,          activeIcon: Icons.task,            label: 'Tasks'),
    (path: '/certificates',icon: Icons.verified_outlined,      activeIcon: Icons.verified,        label: 'Certs'),
    (path: '/notifications',icon: Icons.notifications_outlined, activeIcon: Icons.notifications,  label: 'Notifs'),
  ];

  int _currentIndex(String location) {
    for (var i = 0; i < _tabs.length; i++) {
      if (location.startsWith(_tabs[i].path)) return i;
    }
    return 0;
  }

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).matchedLocation;
    return Scaffold(
      body: child,
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex(location),
        onTap: (i) => context.go(_tabs[i].path),
        items: _tabs.map((t) => BottomNavigationBarItem(
          icon: Icon(t.icon),
          activeIcon: Icon(t.activeIcon),
          label: t.label,
        )).toList(),
      ),
    );
  }
}

// ── Placeholder Dashboard screen ────────────────────────────────

class _DashboardScreen extends StatelessWidget {
  const _DashboardScreen();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Dashboard')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text('Welcome back!', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text('COO System', style: TextStyle(color: Colors.grey.shade500)),
          const SizedBox(height: 24),

          // ── Quick action cards ──────────────────────────────
          Row(children: [
            _QuickCard(Icons.add_circle_outline, 'New Application', AppTheme.primary,
              () => context.push('/applications/new')),
            const SizedBox(width: 12),
            _QuickCard(Icons.qr_code_scanner, 'Verify Certificate', AppTheme.success,
              () => context.push('/verify')),
          ]),
          const SizedBox(height: 12),
          Row(children: [
            _QuickCard(Icons.task_outlined, 'Task Queue', AppTheme.warning,
              () => context.go('/tasks')),
            const SizedBox(width: 12),
            _QuickCard(Icons.verified_outlined, 'Certificates', AppTheme.accent,
              () => context.go('/certificates')),
          ]),
        ],
      ),
    );
  }
}

class _QuickCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  const _QuickCard(this.icon, this.label, this.color, this.onTap);

  @override
  Widget build(BuildContext context) => Expanded(
    child: GestureDetector(
      onTap: onTap,
      child: Container(
        height: 90,
        decoration: BoxDecoration(
          color: color.withOpacity(0.1),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: color.withOpacity(0.25)),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: color, size: 28),
            const SizedBox(height: 8),
            Text(label, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: color)),
          ],
        ),
      ),
    ),
  );
}
