import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'package:sahel_academy/data/repositories/parrainage_repository.dart';
import 'package:sahel_academy/features/parrainage/parrainage_screen.dart';
import 'package:sahel_academy/models/parrainage.dart';

/// Réponse type de `GET /affiliation/me`.
Map<String, dynamic> _json({
  int solde = 3250,
  bool peutRetirer = false,
  bool partenaire = false,
  Map<String, dynamic>? retraitEnCours,
  List<Map<String, dynamic>> retraits = const [],
}) => {
  'code': 'WP5ZM4',
  'lien': 'https://sahel-academy.com/app/invite/WP5ZM4',
  'regles': {
    'gainInvitation': 1,
    'seuilRetrait': 5000,
    'commissionPartenaire': 2000,
  },
  'solde': solde,
  'progression': solde / 5000,
  'peutRetirer': peutRetirer,
  'retraitEnCours': retraitEnCours,
  'partenaire': partenaire,
  'partenaireDepuis': partenaire ? '2026-12-01T10:00:00.000Z' : null,
  'gainsInvitations': 1250,
  'gainsCommissions': partenaire ? 2000 : 0,
  'totalRetire': 0,
  'filleulsValides': 1250,
  'filleulsEnAttente': 1,
  'filleuls': [
    {'prenom': 'Moussa', 'date': '2026-12-01T10:00:00.000Z', 'valide': true},
    {'prenom': 'Fatou', 'date': '2026-12-01T10:00:00.000Z', 'valide': false},
  ],
  'mouvements': [
    {
      'id': 'm2',
      'type': 'COMMISSION',
      'montant': 2000,
      'libelle': 'Moussa s\'est inscrit à « Anglais »',
      'createdAt': '2026-12-02T10:00:00.000Z',
    },
    {
      'id': 'm1',
      'type': 'INVITATION',
      'montant': 1,
      'libelle': 'Moussa a rejoint Sahel Academy',
      'createdAt': '2026-12-01T10:00:00.000Z',
    },
  ],
  'retraits': retraits,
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

Future<void> _afficher(WidgetTester tester, Map<String, dynamic> json) async {
  tester.view.physicalSize = const Size(390 * 3, 2600 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ChangeNotifierProvider<ParrainageRepository>.value(
      value: _FauxRepo(EspaceParrainage.fromJson(json)),
      child: const MaterialApp(home: ParrainageScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  test('EspaceParrainage.fromJson lit la réponse du backend', () {
    final e = EspaceParrainage.fromJson(_json());
    expect(e.code, 'WP5ZM4');
    expect(e.solde, 3250);
    expect(e.regles.seuilRetrait, 5000);
    expect(e.restantAvantRetrait, 1750);
    expect(e.retraitEnCours, isNull);
    expect(e.mouvements.first.type, TypeMouvement.commission);
    expect(e.filleuls.where((f) => f.valide).length, 1);
    expect(e.dernierRefus, isNull);

    final refuse = EspaceParrainage.fromJson(
      _json(
        retraits: [
          {
            'id': 'r1',
            'montant': 5000,
            'statut': 'REFUSE',
            'note': 'Pièce manquante',
          },
        ],
      ),
    );
    expect(refuse.dernierRefus?.note, 'Pièce manquante');
  });

  test('CodeInvitation.normaliser', () {
    expect(CodeInvitation.normaliser(' wp5zm4 '), 'WP5ZM4');
    expect(CodeInvitation.normaliser('ab'), isNull);
    expect(CodeInvitation.normaliser('AB-12'), isNull);
    expect(CodeInvitation.normaliser(null), isNull);
  });

  testWidgets('cagnotte sous le seuil : progression, pas de retrait', (
    tester,
  ) async {
    await _afficher(tester, _json());
    expect(find.text('WP5ZM4'), findsOneWidget);
    expect(find.textContaining('Plus que 1'), findsOneWidget);
    expect(find.text('Demander mon retrait'), findsNothing);
    expect(find.text('Deviens partenaire officiel'), findsOneWidget);
    expect(find.text('Mes gains'), findsOneWidget);
    expect(find.text('Quelqu\'un t\'a invité ?'), findsOneWidget);
    expect(find.text('Moussa'), findsOneWidget);
    expect(find.text('Profil à compléter'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('seuil atteint : bouton de retrait', (tester) async {
    await _afficher(tester, _json(solde: 5200, peutRetirer: true));
    expect(find.text('Demander mon retrait'), findsOneWidget);
    await tester.tap(find.text('Demander mon retrait'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Retirer'), findsWidgets);
    expect(find.text('Demander'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('retrait en cours et partenaire', (tester) async {
    await _afficher(
      tester,
      _json(
        solde: 5200,
        partenaire: true,
        retraitEnCours: {
          'id': 'r1',
          'montant': 5200,
          'demandeLe': '2026-12-03T10:00:00.000Z',
        },
      ),
    );
    expect(find.textContaining('demandé. Passe le récupérer'), findsOneWidget);
    expect(find.text('Demander mon retrait'), findsNothing);
    expect(find.text('Partenaire officiel de Sahel Academy'), findsOneWidget);
    expect(find.textContaining('de commissions gagnées'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
