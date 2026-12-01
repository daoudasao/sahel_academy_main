import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:sahel_academy/data/repositories/parrainage_repository.dart';
import 'package:sahel_academy/features/parrainage/parrainage_screen.dart';
import 'package:sahel_academy/models/parrainage.dart';

/// Réponse type de `GET /affiliation/me`.
final _json = <String, dynamic>{
  'code': 'WP5ZM4',
  'lien': 'https://sahel-academy.com/app/invite/WP5ZM4',
  'filleulsValides': 5,
  'filleulsEnAttente': 1,
  'prochainPalier': {'id': 'p2', 'seuil': 10, 'titre': 'Un cours gratuit'},
  'progression': 0.28,
  'paliers': [
    {'id': 'p1', 'seuil': 3, 'titre': 'T-shirt', 'type': 'AUTRE', 'atteint': true},
    {
      'id': 'p2',
      'seuil': 10,
      'titre': 'Un cours gratuit',
      'type': 'FORMATION_GRATUITE',
      'formation': {'id': 'f', 'titre': 'Anglais'},
      'description': '',
      'atteint': false,
    },
  ],
  'recompenses': [
    {
      'id': 'r1',
      'statut': 'DEBLOQUEE',
      'palier': {'id': 'p1', 'seuil': 3, 'titre': 'T-shirt'},
      'debloqueeLe': '2026-12-01T10:00:00.000Z',
    },
  ],
  'filleuls': [
    {'prenom': 'Moussa', 'date': '2026-12-01T10:00:00.000Z', 'valide': true},
    {'prenom': 'Fatou', 'date': '2026-12-01T10:00:00.000Z', 'valide': false},
  ],
  'peutSaisirCode': true,
};

class _FauxRepo extends ParrainageRepository {
  final EspaceParrainage? _e;
  _FauxRepo(this._e);

  @override
  EspaceParrainage? get espace => _e;

  @override
  Future<void> charger({bool forcer = false}) async {}

  @override
  Future<String?> rattacherCodeEnAttente() async => null;
}

void main() {
  test('EspaceParrainage.fromJson lit la réponse du backend', () {
    final e = EspaceParrainage.fromJson(_json);
    expect(e.code, 'WP5ZM4');
    expect(e.restantProchainPalier, 5);
    expect(e.paliers.first.atteint, isTrue);
    expect(e.paliers.last.type, TypeRecompense.formationGratuite);
    expect(e.paliers.last.formationTitre, 'Anglais');
    expect(e.paliers.last.description, isNull);
    expect(e.recompenses.single.statut, StatutRecompense.debloquee);
    expect(e.filleuls.where((f) => f.valide).length, 1);
  });

  test('CodeInvitation.normaliser', () {
    expect(CodeInvitation.normaliser(' wp5zm4 '), 'WP5ZM4');
    expect(CodeInvitation.normaliser('ab'), isNull);
    expect(CodeInvitation.normaliser('AB-12'), isNull);
    expect(CodeInvitation.normaliser(null), isNull);
  });

  testWidgets('écran parrainage : code, progression, paliers, filleuls', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390 * 3, 2400 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ChangeNotifierProvider<ParrainageRepository>.value(
        value: _FauxRepo(EspaceParrainage.fromJson(_json)),
        child: const MaterialApp(home: ParrainageScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('WP5ZM4'), findsOneWidget);
    expect(find.text('Plus que 5 pour gagner : Un cours gratuit'), findsOneWidget);
    expect(find.text('Quelqu\'un t\'a invité ?'), findsOneWidget);
    expect(find.text('Les cadeaux à gagner'), findsOneWidget);
    expect(find.text('Mes cadeaux'), findsOneWidget);
    expect(find.text('Moussa'), findsOneWidget);
    expect(find.text('Profil à compléter'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
