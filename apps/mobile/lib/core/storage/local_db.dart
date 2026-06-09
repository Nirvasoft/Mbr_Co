import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path_provider/path_provider.dart';
import 'package:path/path.dart' as p;
import 'dart:io';

part 'local_db.g.dart';

// ─── Tables ───────────────────────────────────────────────────

/// Offline COO application drafts
@DataClassName('LocalDraft')
class LocalDrafts extends Table {
  TextColumn get id           => text()();
  TextColumn get templateId   => text()();
  TextColumn get cooType      => text()();
  TextColumn get formDataJson => text()();
  DateTimeColumn get lastModified => dateTime()();
  BoolColumn get isSynced     => boolean().withDefault(const Constant(false))();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

/// Offline attachment references
@DataClassName('LocalAttachment')
class LocalAttachments extends Table {
  TextColumn get id        => text()();
  TextColumn get draftId   => text().references(LocalDrafts, #id)();
  TextColumn get fileName  => text()();
  TextColumn get localPath => text()();
  TextColumn get mimeType  => text()();
  IntColumn  get sizeBytes => integer()();
  DateTimeColumn get addedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

// ─── Database ─────────────────────────────────────────────────

@DriftDatabase(tables: [LocalDrafts, LocalAttachments])
class LocalDatabase extends _$LocalDatabase {
  LocalDatabase() : super(_openConnection());

  @override
  int get schemaVersion => 1;

  // ── Drafts ────────────────────────────────────────────────

  Future<List<LocalDraft>> getAllDrafts() =>
      (select(localDrafts)..orderBy([(t) => OrderingTerm.desc(t.lastModified)])).get();

  Future<LocalDraft?> getDraftById(String id) =>
      (select(localDrafts)..where((t) => t.id.equals(id))).getSingleOrNull();

  Future<void> upsertDraft(LocalDraftsCompanion draft) =>
      into(localDrafts).insertOnConflictUpdate(draft);

  Future<void> markDraftSynced(String id) =>
      (update(localDrafts)..where((t) => t.id.equals(id))).write(
        const LocalDraftsCompanion(isSynced: Value(true)),
      );

  Future<void> deleteDraft(String id) =>
      (delete(localDrafts)..where((t) => t.id.equals(id))).go();

  // ── Attachments ───────────────────────────────────────────

  Future<List<LocalAttachment>> getAttachmentsForDraft(String draftId) =>
      (select(localAttachments)..where((t) => t.draftId.equals(draftId))).get();

  Future<void> insertAttachment(LocalAttachmentsCompanion a) =>
      into(localAttachments).insert(a);

  Future<void> deleteAttachmentsForDraft(String draftId) =>
      (delete(localAttachments)..where((t) => t.draftId.equals(draftId))).go();
}

LazyDatabase _openConnection() {
  return LazyDatabase(() async {
    final dir  = await getApplicationDocumentsDirectory();
    final file = File(p.join(dir.path, 'member_coo_drafts.sqlite'));
    return NativeDatabase.createInBackground(file);
  });
}
