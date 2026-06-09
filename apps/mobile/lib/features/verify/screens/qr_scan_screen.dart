import 'package:flutter/material.dart';
import 'package:flutter_zxing/flutter_zxing.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/verify_bloc.dart';

class QrScanScreen extends StatelessWidget {
  const QrScanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: const Text('Scan QR Code'),
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
      ),
      body: Stack(
        children: [
          ReaderWidget(
            onScan: (result) {
              if (result.isValid && result.text != null) {
                context.read<VerifyBloc>().add(VerifyQrScanned(result.text!));
                context.push('/verify/result');
              }
            },
            scanDelay: const Duration(milliseconds: 500),
            resolution: ResolutionPreset.high,
            lensDirection: CameraLensDirection.back,
          ),
          Positioned(
            bottom: 60, left: 0, right: 0,
            child: Text(
              'Point camera at COO certificate QR code',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white.withOpacity(0.8), fontSize: 14),
            ),
          ),
        ],
      ),
    );
  }
}
