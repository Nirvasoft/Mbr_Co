import 'package:flutter/material.dart';

/// App-wide theme — dark primary with brand blue accent.
class AppTheme {
  AppTheme._();

  // ── Brand colours ─────────────────────────────────────────
  static const Color primary     = Color(0xFF4F72FA);
  static const Color primaryDark = Color(0xFF3B5BDB);
  static const Color accent      = Color(0xFF8B5CF6);
  static const Color success     = Color(0xFF22C55E);
  static const Color warning     = Color(0xFFF59E0B);
  static const Color error       = Color(0xFFEF4444);
  static const Color info        = Color(0xFF3B82F6);

  // ── Dark theme ────────────────────────────────────────────
  static ThemeData get dark => ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: const ColorScheme.dark(
      primary:   primary,
      secondary: accent,
      surface:   Color(0xFF0F1629),
      error:     error,
    ),
    scaffoldBackgroundColor: const Color(0xFF0A0F1E),
    textTheme: _textTheme(Brightness.dark),
    appBarTheme: const AppBarTheme(
      backgroundColor: Color(0xFF0B1221),
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontSize: 18, fontWeight: FontWeight.w700, color: Colors.white,
      ),
    ),
    cardTheme: CardThemeData(
      color: const Color(0xFF111827),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      elevation: 0,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFF1C2537),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0xFF1E2D45)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0xFF1E2D45)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: primary, width: 1.5),
      ),
      labelStyle: const TextStyle(color: Color(0xFF6B7499)),
      hintStyle: const TextStyle(color: Color(0xFF3D4A6B)),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: primary,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: primary,
        side: const BorderSide(color: primary),
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: const Color(0xFF1C2537),
      selectedColor: primary.withOpacity(0.2),
      labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
    bottomNavigationBarTheme: const BottomNavigationBarThemeData(
      backgroundColor: Color(0xFF0B1221),
      selectedItemColor: primary,
      unselectedItemColor: Color(0xFF4A5578),
      type: BottomNavigationBarType.fixed,
      elevation: 0,
    ),
    dividerTheme: const DividerThemeData(color: Color(0xFF1E2D45), thickness: 1),
  );

  // ── Light theme ───────────────────────────────────────────
  static ThemeData get light => ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    colorScheme: const ColorScheme.light(
      primary:   primary,
      secondary: accent,
      error:     error,
    ),
    textTheme: _textTheme(Brightness.light),
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      foregroundColor: Color(0xFF0F1629),
      elevation: 0,
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: primary,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
  );

  static TextTheme _textTheme(Brightness b) {
    return b == Brightness.dark
        ? ThemeData.dark().textTheme
        : ThemeData.light().textTheme;
  }

  // ── Status colours ────────────────────────────────────────
  static Color statusColor(String status) => switch (status.toUpperCase()) {
    'APPROVED' || 'ISSUED' || 'DELIVERED' || 'COMPLETED' || 'VALID' => success,
    'REJECTED' || 'FAILED' || 'REVOKED'  => error,
    'PENDING'  || 'QUEUED'               => warning,
    'DRAFT'                              => info,
    _ => Colors.grey,
  };
}
