/// Parrainage : code d'invitation, filleuls, paliers et cadeaux
/// (`GET /affiliation/me`).
library;

enum TypeRecompense { formationGratuite, reduction, autre }

enum StatutRecompense { debloquee, remise, refusee }

TypeRecompense _type(Object? v) => switch (v) {
  'FORMATION_GRATUITE' => TypeRecompense.formationGratuite,
  'REDUCTION' => TypeRecompense.reduction,
  _ => TypeRecompense.autre,
};

StatutRecompense _statut(Object? v) => switch (v) {
  'REMISE' => StatutRecompense.remise,
  'REFUSEE' => StatutRecompense.refusee,
  _ => StatutRecompense.debloquee,
};

DateTime? _date(Object? v) => v == null ? null : DateTime.tryParse('$v');

int _int(Object? v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;

/// Palier défini par l'équipe : à [seuil] filleuls validés, on gagne le cadeau.
class PalierParrainage {
  final String id;
  final int seuil;
  final String titre;
  final String? description;
  final TypeRecompense type;
  final String? formationTitre;
  final bool atteint;

  const PalierParrainage({
    required this.id,
    required this.seuil,
    required this.titre,
    this.description,
    this.type = TypeRecompense.autre,
    this.formationTitre,
    this.atteint = false,
  });

  factory PalierParrainage.fromJson(Map<String, dynamic> json) {
    final formation = json['formation'];
    return PalierParrainage(
      id: '${json['id']}',
      seuil: _int(json['seuil']),
      titre: '${json['titre'] ?? ''}',
      description: (json['description'] as String?)?.trim().isEmpty ?? true
          ? null
          : json['description'] as String,
      type: _type(json['type']),
      formationTitre: formation is Map ? formation['titre']?.toString() : null,
      atteint: json['atteint'] == true,
    );
  }
}

/// Cadeau débloqué en atteignant un palier (remis après validation de l'équipe).
class RecompenseParrainage {
  final String id;
  final StatutRecompense statut;
  final PalierParrainage palier;
  final DateTime? debloqueeLe;

  const RecompenseParrainage({
    required this.id,
    required this.statut,
    required this.palier,
    this.debloqueeLe,
  });

  factory RecompenseParrainage.fromJson(Map<String, dynamic> json) =>
      RecompenseParrainage(
        id: '${json['id']}',
        statut: _statut(json['statut']),
        palier: PalierParrainage.fromJson(
          Map<String, dynamic>.from(json['palier'] as Map? ?? const {}),
        ),
        debloqueeLe: _date(json['debloqueeLe']),
      );
}

/// Personne invitée (prénom seulement, par discrétion).
class Filleul {
  final String prenom;
  final DateTime? date;

  /// Faux tant que son profil n'est pas complet (téléphone manquant).
  final bool valide;

  const Filleul({required this.prenom, this.date, this.valide = false});

  factory Filleul.fromJson(Map<String, dynamic> json) => Filleul(
    prenom: '${json['prenom'] ?? ''}',
    date: _date(json['date']),
    valide: json['valide'] == true,
  );
}

class EspaceParrainage {
  final String code;
  final String lien;
  final int filleulsValides;
  final int filleulsEnAttente;
  final PalierParrainage? prochainPalier;

  /// Progression (0 → 1) entre le palier franchi précédent et le suivant.
  final double progression;
  final List<PalierParrainage> paliers;
  final List<RecompenseParrainage> recompenses;
  final List<Filleul> filleuls;

  /// Vrai tant que l'utilisateur peut encore saisir le code d'un parrain.
  final bool peutSaisirCode;

  const EspaceParrainage({
    required this.code,
    required this.lien,
    this.filleulsValides = 0,
    this.filleulsEnAttente = 0,
    this.prochainPalier,
    this.progression = 0,
    this.paliers = const [],
    this.recompenses = const [],
    this.filleuls = const [],
    this.peutSaisirCode = false,
  });

  /// Nombre de filleuls manquants pour le prochain palier (0 s'il n'y en a plus).
  int get restantProchainPalier => prochainPalier == null
      ? 0
      : (prochainPalier!.seuil - filleulsValides).clamp(0, 1 << 30);

  factory EspaceParrainage.fromJson(Map<String, dynamic> json) {
    List<T> liste<T>(String cle, T Function(Map<String, dynamic>) f) =>
        (json[cle] as List? ?? const [])
            .whereType<Map>()
            .map((e) => f(Map<String, dynamic>.from(e)))
            .toList();
    final prochain = json['prochainPalier'];
    final progression = json['progression'];
    return EspaceParrainage(
      code: '${json['code'] ?? ''}',
      lien: '${json['lien'] ?? ''}',
      filleulsValides: _int(json['filleulsValides']),
      filleulsEnAttente: _int(json['filleulsEnAttente']),
      prochainPalier: prochain is Map
          ? PalierParrainage.fromJson(Map<String, dynamic>.from(prochain))
          : null,
      progression: progression is num
          ? progression.toDouble().clamp(0, 1).toDouble()
          : 0,
      paliers: liste('paliers', PalierParrainage.fromJson),
      recompenses: liste('recompenses', RecompenseParrainage.fromJson),
      filleuls: liste('filleuls', Filleul.fromJson),
      peutSaisirCode: json['peutSaisirCode'] == true,
    );
  }
}
