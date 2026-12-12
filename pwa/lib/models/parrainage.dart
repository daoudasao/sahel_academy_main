/// Parrainage : code d'invitation, cagnotte (F CFA), retraits à l'agence,
/// statut de partenaire officiel et filleuls (`GET /affiliation/me`).
library;

enum TypeMouvement { invitation, commission, retrait }

enum StatutRetrait { enAttente, paye, refuse }

TypeMouvement _typeMouvement(Object? v) => switch (v) {
  'COMMISSION' => TypeMouvement.commission,
  'RETRAIT' => TypeMouvement.retrait,
  _ => TypeMouvement.invitation,
};

StatutRetrait _statutRetrait(Object? v) => switch (v) {
  'PAYE' => StatutRetrait.paye,
  'REFUSE' => StatutRetrait.refuse,
  _ => StatutRetrait.enAttente,
};

DateTime? _date(Object? v) => v == null ? null : DateTime.tryParse('$v');

int _int(Object? v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;

String? _texte(Object? v) {
  final t = v?.toString().trim() ?? '';
  return t.isEmpty ? null : t;
}

/// Règles fixées par l'équipe (montants en F CFA).
class ReglesParrainage {
  /// Gain par ami inscrit (profil complet).
  final int gainInvitation;

  /// Solde minimum pour demander un retrait à l'agence.
  final int seuilRetrait;

  /// Commission par défaut d'un partenaire par ami inscrit à une formation
  /// (0 = uniquement les formations qui ont leur propre montant).
  final int commissionPartenaire;

  const ReglesParrainage({
    this.gainInvitation = 1,
    this.seuilRetrait = 5000,
    this.commissionPartenaire = 0,
  });

  factory ReglesParrainage.fromJson(Map<String, dynamic> json) =>
      ReglesParrainage(
        gainInvitation: _int(json['gainInvitation']),
        seuilRetrait: _int(json['seuilRetrait']).clamp(1, 1 << 30),
        commissionPartenaire: _int(json['commissionPartenaire']),
      );
}

/// Ligne de la cagnotte : gain (positif) ou retrait payé (négatif).
class MouvementParrainage {
  final String id;
  final TypeMouvement type;
  final int montant;
  final String libelle;
  final DateTime? date;

  const MouvementParrainage({
    required this.id,
    required this.type,
    required this.montant,
    required this.libelle,
    this.date,
  });

  factory MouvementParrainage.fromJson(Map<String, dynamic> json) =>
      MouvementParrainage(
        id: '${json['id']}',
        type: _typeMouvement(json['type']),
        montant: _int(json['montant']),
        libelle: '${json['libelle'] ?? ''}',
        date: _date(json['createdAt']),
      );
}

/// Demande de retrait de la cagnotte, payée à l'agence.
class RetraitParrainage {
  final String id;
  final int montant;
  final StatutRetrait statut;
  final DateTime? demandeLe;
  final DateTime? traiteLe;

  /// Motif d'un refus.
  final String? note;

  const RetraitParrainage({
    required this.id,
    required this.montant,
    this.statut = StatutRetrait.enAttente,
    this.demandeLe,
    this.traiteLe,
    this.note,
  });

  factory RetraitParrainage.fromJson(Map<String, dynamic> json) =>
      RetraitParrainage(
        id: '${json['id']}',
        montant: _int(json['montant']),
        statut: _statutRetrait(json['statut']),
        demandeLe: _date(json['demandeLe']),
        traiteLe: _date(json['traiteLe']),
        note: _texte(json['note']),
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
  final ReglesParrainage regles;

  /// Solde de la cagnotte (F CFA).
  final int solde;

  /// Progression (0 → 1) vers le seuil de retrait.
  final double progression;
  final bool peutRetirer;

  /// Demande envoyée, en attente de paiement à l'agence.
  final RetraitParrainage? retraitEnCours;

  /// Partenaire officiel (depuis son premier retrait payé).
  final bool partenaire;
  final DateTime? partenaireDepuis;

  final int gainsInvitations;
  final int gainsCommissions;
  final int totalRetire;
  final int filleulsValides;
  final int filleulsEnAttente;
  final List<Filleul> filleuls;
  final List<MouvementParrainage> mouvements;
  final List<RetraitParrainage> retraits;

  /// Vrai tant que l'utilisateur peut encore saisir le code d'un parrain.
  final bool peutSaisirCode;

  const EspaceParrainage({
    required this.code,
    required this.lien,
    this.regles = const ReglesParrainage(),
    this.solde = 0,
    this.progression = 0,
    this.peutRetirer = false,
    this.retraitEnCours,
    this.partenaire = false,
    this.partenaireDepuis,
    this.gainsInvitations = 0,
    this.gainsCommissions = 0,
    this.totalRetire = 0,
    this.filleulsValides = 0,
    this.filleulsEnAttente = 0,
    this.filleuls = const [],
    this.mouvements = const [],
    this.retraits = const [],
    this.peutSaisirCode = false,
  });

  /// Montant qui manque pour pouvoir retirer (0 si le seuil est atteint).
  int get restantAvantRetrait =>
      (regles.seuilRetrait - solde).clamp(0, 1 << 30);

  /// Dernier retrait refusé, s'il est plus récent que toute autre demande.
  RetraitParrainage? get dernierRefus {
    if (retraitEnCours != null || retraits.isEmpty) return null;
    final dernier = retraits.first;
    return dernier.statut == StatutRetrait.refuse ? dernier : null;
  }

  factory EspaceParrainage.fromJson(Map<String, dynamic> json) {
    List<T> liste<T>(String cle, T Function(Map<String, dynamic>) f) =>
        (json[cle] as List? ?? const [])
            .whereType<Map>()
            .map((e) => f(Map<String, dynamic>.from(e)))
            .toList();
    Map<String, dynamic>? objet(String cle) {
      final v = json[cle];
      return v is Map ? Map<String, dynamic>.from(v) : null;
    }

    final progression = json['progression'];
    final regles = objet('regles');
    final enCours = objet('retraitEnCours');
    return EspaceParrainage(
      code: '${json['code'] ?? ''}',
      lien: '${json['lien'] ?? ''}',
      regles: regles == null
          ? const ReglesParrainage()
          : ReglesParrainage.fromJson(regles),
      solde: _int(json['solde']),
      progression: progression is num
          ? progression.toDouble().clamp(0, 1).toDouble()
          : 0,
      peutRetirer: json['peutRetirer'] == true,
      retraitEnCours: enCours == null
          ? null
          : RetraitParrainage.fromJson(enCours),
      partenaire: json['partenaire'] == true,
      partenaireDepuis: _date(json['partenaireDepuis']),
      gainsInvitations: _int(json['gainsInvitations']),
      gainsCommissions: _int(json['gainsCommissions']),
      totalRetire: _int(json['totalRetire']),
      filleulsValides: _int(json['filleulsValides']),
      filleulsEnAttente: _int(json['filleulsEnAttente']),
      filleuls: liste('filleuls', Filleul.fromJson),
      mouvements: liste('mouvements', MouvementParrainage.fromJson),
      retraits: liste('retraits', RetraitParrainage.fromJson),
      peutSaisirCode: json['peutSaisirCode'] == true,
    );
  }
}
