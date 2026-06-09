import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:io';

/// Document upload widget — camera capture or file picker.
/// Returns a list of selected [File]s via [onFilesSelected].
class DocumentUploader extends StatefulWidget {
  final void Function(List<File> files) onFilesSelected;
  final int maxFiles;
  final List<String> allowedExtensions;

  const DocumentUploader({
    super.key,
    required this.onFilesSelected,
    this.maxFiles = 5,
    this.allowedExtensions = const ['pdf', 'jpg', 'jpeg', 'png'],
  });

  @override
  State<DocumentUploader> createState() => _DocumentUploaderState();
}

class _DocumentUploaderState extends State<DocumentUploader> {
  final List<File> _files = [];
  final _imagePicker = ImagePicker();

  Future<void> _pickFromGallery() async {
    final picked = await _imagePicker.pickMultiImage(imageQuality: 85);
    if (picked.isEmpty) return;
    final files = picked.take(widget.maxFiles - _files.length).map((xf) => File(xf.path)).toList();
    setState(() => _files.addAll(files));
    widget.onFilesSelected(List.from(_files));
  }

  Future<void> _pickFromCamera() async {
    final picked = await _imagePicker.pickImage(source: ImageSource.camera, imageQuality: 85);
    if (picked == null) return;
    setState(() => _files.add(File(picked.path)));
    widget.onFilesSelected(List.from(_files));
  }

  Future<void> _pickFiles() async {
    final result = await FilePicker.platform.pickFiles(
      allowMultiple: true,
      type: FileType.custom,
      allowedExtensions: widget.allowedExtensions,
    );
    if (result == null) return;
    final files = result.paths
        .whereType<String>()
        .take(widget.maxFiles - _files.length)
        .map((p) => File(p))
        .toList();
    setState(() => _files.addAll(files));
    widget.onFilesSelected(List.from(_files));
  }

  void _remove(int index) {
    setState(() => _files.removeAt(index));
    widget.onFilesSelected(List.from(_files));
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // ── Upload buttons ──────────────────────────────────────
        Row(
          children: [
            _UploadButton(Icons.photo_library_outlined, 'Gallery', _pickFromGallery),
            const SizedBox(width: 8),
            _UploadButton(Icons.camera_alt_outlined, 'Camera', _pickFromCamera),
            const SizedBox(width: 8),
            _UploadButton(Icons.attach_file, 'File', _pickFiles),
          ],
        ),
        // ── File list ───────────────────────────────────────────
        if (_files.isNotEmpty) ...[
          const SizedBox(height: 12),
          ..._files.asMap().entries.map((e) => Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: const Color(0xFF1C2537),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFF263045)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.insert_drive_file_outlined, size: 18, color: Colors.grey),
                  const SizedBox(width: 8),
                  Expanded(child: Text(e.value.path.split('/').last, style: const TextStyle(fontSize: 12), overflow: TextOverflow.ellipsis)),
                  GestureDetector(
                    onTap: () => _remove(e.key),
                    child: const Icon(Icons.close, size: 16, color: Colors.grey),
                  ),
                ],
              ),
            ),
          )),
        ],
      ],
    );
  }
}

class _UploadButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const _UploadButton(this.icon, this.label, this.onTap);

  @override
  Widget build(BuildContext context) => Expanded(
    child: OutlinedButton.icon(
      icon: Icon(icon, size: 16),
      label: Text(label, style: const TextStyle(fontSize: 12)),
      style: OutlinedButton.styleFrom(
        padding: const EdgeInsets.symmetric(vertical: 10),
        side: const BorderSide(color: Color(0xFF263045)),
      ),
      onPressed: onTap,
    ),
  );
}
