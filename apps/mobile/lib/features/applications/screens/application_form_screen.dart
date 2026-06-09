import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../blocs/application_bloc.dart';

/// JSON-schema-driven dynamic form renderer.
/// Reads field definitions from the template and renders appropriate inputs.
/// Every change is auto-saved to Drift (offline-first).
class ApplicationFormScreen extends StatefulWidget {
  final String? draftId;
  const ApplicationFormScreen({super.key, this.draftId});

  @override
  State<ApplicationFormScreen> createState() => _ApplicationFormScreenState();
}

class _ApplicationFormScreenState extends State<ApplicationFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final Map<String, dynamic> _formData = {};
  String _cooType = 'FORM_A';
  bool _saving = false;
  String? _currentDraftId;

  // Example schema — in production loaded from API /form-templates/:id
  final List<Map<String, dynamic>> _fields = [
    {'name': 'exporterName',    'label': 'Exporter Name',    'type': 'text',   'required': true},
    {'name': 'exporterAddress', 'label': 'Exporter Address', 'type': 'textarea','required': true},
    {'name': 'consigneeName',   'label': 'Consignee Name',   'type': 'text',   'required': true},
    {'name': 'destinationCountry', 'label': 'Country of Destination', 'type': 'text', 'required': true},
    {'name': 'transportMeans',  'label': 'Means of Transport','type': 'dropdown',
      'options': ['Air', 'Sea', 'Road', 'Rail'], 'required': true},
    {'name': 'portOfLoading',   'label': 'Port of Loading',  'type': 'text',   'required': false},
    {'name': 'invoiceNo',       'label': 'Invoice Number',   'type': 'text',   'required': true},
    {'name': 'invoiceDate',     'label': 'Invoice Date',     'type': 'date',   'required': true},
    {'name': 'remarks',         'label': 'Remarks',          'type': 'textarea','required': false},
  ];

  @override
  void initState() {
    super.initState();
    _currentDraftId = widget.draftId;
  }

  void _autoSave() {
    if (_saving) return;
    _saving = true;
    context.read<ApplicationBloc>().add(SaveDraft(
      templateId: 'default',
      cooType:    _cooType,
      formData:   Map.from(_formData),
      existingDraftId: _currentDraftId,
    ));
    Future.delayed(const Duration(milliseconds: 300), () => _saving = false);
  }

  Widget _buildField(Map<String, dynamic> field) {
    final name  = field['name'] as String;
    final label = field['label'] as String;
    final type  = field['type'] as String;
    final req   = field['required'] as bool? ?? false;

    switch (type) {
      case 'textarea':
        return TextFormField(
          initialValue: _formData[name]?.toString(),
          decoration: InputDecoration(labelText: label),
          maxLines: 3,
          validator: req ? (v) => (v == null || v.isEmpty) ? '$label is required' : null : null,
          onChanged: (v) { _formData[name] = v; _autoSave(); },
        );
      case 'dropdown':
        final opts = (field['options'] as List).cast<String>();
        return DropdownButtonFormField<String>(
          value: _formData[name] as String?,
          decoration: InputDecoration(labelText: label),
          items: opts.map((o) => DropdownMenuItem(value: o, child: Text(o))).toList(),
          onChanged: (v) { _formData[name] = v; _autoSave(); },
          validator: req ? (v) => v == null ? '$label is required' : null : null,
        );
      case 'date':
        return TextFormField(
          initialValue: _formData[name]?.toString(),
          decoration: InputDecoration(labelText: label, suffixIcon: const Icon(Icons.calendar_today_outlined)),
          readOnly: true,
          validator: req ? (v) => (v == null || v.isEmpty) ? '$label is required' : null : null,
          onTap: () async {
            final picked = await showDatePicker(
              context: context,
              initialDate: DateTime.now(),
              firstDate: DateTime(2020),
              lastDate: DateTime(2030),
            );
            if (picked != null) {
              setState(() => _formData[name] = picked.toIso8601String().split('T').first);
              _autoSave();
            }
          },
        );
      default: // text
        return TextFormField(
          initialValue: _formData[name]?.toString(),
          decoration: InputDecoration(labelText: label),
          validator: req ? (v) => (v == null || v.isEmpty) ? '$label is required' : null : null,
          onChanged: (v) { _formData[name] = v; _autoSave(); },
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<ApplicationBloc, ApplicationState>(
      listener: (ctx, state) {
        if (state is DraftSaved) setState(() => _currentDraftId = state.draftId);
        if (state is ApplicationSubmitted) {
          ScaffoldMessenger.of(ctx).showSnackBar(const SnackBar(content: Text('Application submitted!')));
          ctx.go('/applications');
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('New COO Application'),
          actions: [
            TextButton(
              onPressed: () {
                if (_formKey.currentState?.validate() != true) return;
                if (_currentDraftId != null) {
                  context.read<ApplicationBloc>().add(SubmitApplication(_currentDraftId!));
                }
              },
              child: const Text('Submit', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
            ),
          ],
        ),
        body: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              // COO Type selector
              DropdownButtonFormField<String>(
                value: _cooType,
                decoration: const InputDecoration(labelText: 'COO Type'),
                items: ['FORM_A', 'FORM_D', 'CO_GENERIC', 'EUR1', 'CERTIFICATE_OF_ORIGIN']
                    .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                    .toList(),
                onChanged: (v) { setState(() => _cooType = v!); _autoSave(); },
              ),
              const SizedBox(height: 4),
              Row(
                children: [
                  const Icon(Icons.cloud_done_outlined, size: 14, color: Colors.green),
                  const SizedBox(width: 4),
                  Text('Auto-saving offline', style: TextStyle(fontSize: 11, color: Colors.grey.shade500)),
                ],
              ),
              const SizedBox(height: 20),
              ..._fields.expand((f) => [_buildField(f), const SizedBox(height: 16)]),
              const SizedBox(height: 8),
              ElevatedButton(
                onPressed: () => _autoSave(),
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF1C2537)),
                child: const Text('Save Draft'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
