import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

/// A vertical timeline entry for displaying COO application history steps.
class TimelineWidget extends StatelessWidget {
  final List<TimelineStep> steps;
  const TimelineWidget({super.key, required this.steps});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: List.generate(steps.length, (i) {
        final step = steps[i];
        final isLast = i == steps.length - 1;
        return IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // ── Timeline line + dot ────────────────────────────
              SizedBox(
                width: 32,
                child: Column(
                  children: [
                    Container(
                      width: 20, height: 20,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: step.color.withOpacity(0.2),
                        border: Border.all(color: step.color, width: 2),
                      ),
                      child: Icon(step.icon, size: 11, color: step.color),
                    ),
                    if (!isLast)
                      Expanded(child: Container(width: 2, color: const Color(0xFF1E2D45), margin: const EdgeInsets.symmetric(vertical: 2))),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              // ── Step content ───────────────────────────────────
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(bottom: isLast ? 0 : 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(step.title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                      if (step.subtitle != null) ...[
                        const SizedBox(height: 2),
                        Text(step.subtitle!, style: const TextStyle(fontSize: 12, color: Colors.grey)),
                      ],
                      if (step.timestamp != null) ...[
                        const SizedBox(height: 2),
                        Text(step.timestamp!, style: const TextStyle(fontSize: 11, color: Colors.grey)),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

class TimelineStep {
  final String title;
  final String? subtitle;
  final String? timestamp;
  final Color color;
  final IconData icon;

  const TimelineStep({
    required this.title,
    this.subtitle,
    this.timestamp,
    this.color = AppTheme.primary,
    this.icon  = Icons.circle,
  });

  factory TimelineStep.fromStatus(String status, {String? actor, String? timestamp}) {
    final color = AppTheme.statusColor(status);
    final icon  = switch (status.toUpperCase()) {
      'SUBMITTED'  => Icons.send_outlined,
      'APPROVED'   => Icons.check_circle_outlined,
      'REJECTED'   => Icons.cancel_outlined,
      'ISSUED'     => Icons.verified_outlined,
      'REWORK'     => Icons.edit_outlined,
      'DRAFT'      => Icons.edit_note_outlined,
      _ => Icons.circle,
    };
    return TimelineStep(title: status, subtitle: actor, timestamp: timestamp, color: color, icon: icon);
  }
}
