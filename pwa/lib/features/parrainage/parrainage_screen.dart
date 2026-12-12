import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/parrainage_repository.dart';
import '../../models/parrainage.dart';
import '../../widgets/bouton_whatsapp.dart' show couleurWhatsapp;
import '../../widgets/erreur_chargement.dart';

// NB Shorebird : toutes les icônes de cet écran existent déjà dans la release
// 1.1.3+109. En ajouter une nouvelle modifierait la police d'icônes (asset)
// et empêcherait de livrer l'écran en patch.

/// Espace parrainage : cagnotte (F CFA) et retrait à l'agence, statut de
/// partenaire officiel, code et lien d'invitation, historique et filleuls.
class ParrainageScreen extends StatefulWidget {
  const ParrainageScreen({super.key});

  @override
  State<ParrainageScreen> createState() => _ParrainageScreenState();
}

class _ParrainageScreenState extends State<ParrainageScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _initialiser());
  }

  Future<void> _initialiser() async {
    final repo = context.read<ParrainageRepository>();
    final messenger = ScaffoldMessenger.of(context);
    await repo.charger(forcer: true);
    // Arrivé ici par un lien d'invitation alors que déjà connecté.
    if (repo.espace?.peutSaisirCode == true) {
      final parrain = await repo.rattacherCodeEnAttente();
      if (parrain != null) {
        messenger.showSnackBar(
          SnackBar(
            content: Text('Tu as rejoint Sahel Academy grâce à $parrain 🎉'),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = context.watch<ParrainageRepository>();
    final espace = repo.espace;

    Widget corps;
    if (espace == null && repo.enChargement) {
      corps = const Center(child: CircularProgressIndicator());
    } else if (espace == null) {
      corps = ErreurChargement(
        message: repo.erreur,
        onRetry: () => repo.charger(forcer: true),
      );
    } else {
      corps = RefreshIndicator(
        onRefresh: () => repo.charger(forcer: true),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          children: [
            _Cagnotte(espace: espace),
            const SizedBox(height: 16),
            _Partenaire(espace: espace),
            const SizedBox(height: 16),
            _CarteCode(espace: espace),
            if (espace.peutSaisirCode) ...[
              const SizedBox(height: 16),
              const _SaisieCodeParrain(),
            ],
            if (espace.mouvements.isNotEmpty) ...[
              const SizedBox(height: 24),
              _Historique(espace: espace),
            ],
            const SizedBox(height: 24),
            _Filleuls(espace: espace),
          ],
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Parrainage'),
        // Ouvert par un lien d'invitation : pas d'écran précédent.
        leading: (GoRouter.maybeOf(context)?.canPop() ?? true)
            ? null
            : IconButton(
                tooltip: 'Fermer',
                icon: const Icon(Icons.close_rounded),
                onPressed: () => GoRouter.of(context).go('/actualite'),
              ),
      ),
      body: corps,
    );
  }
}

/// « 5 000 F » (plus court que « FCFA » dans les gros chiffres).
String _f(int montant) => formatFcfa(montant).replaceAll('FCFA', 'F');

// ─────────────────────────────────────────
// Cagnotte : solde, progression, retrait
// ─────────────────────────────────────────

class _Cagnotte extends StatelessWidget {
  final EspaceParrainage espace;
  const _Cagnotte({required this.espace});

  Future<void> _demanderRetrait(BuildContext context) async {
    final repo = context.read<ParrainageRepository>();
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(
          Icons.payments_outlined,
          color: AppColors.emerald,
          size: 32,
        ),
        title: Text('Retirer ${_f(espace.solde)} ?'),
        content: Text(
          'Ta demande est envoyée à l\'équipe Sahel Academy. Tu récupères ton '
          'argent en espèces à l\'agence : présente-toi avec ton code '
          '${espace.code}.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Demander'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await repo.demanderRetrait();
      HapticFeedback.mediumImpact();
      messenger.showSnackBar(
        const SnackBar(
          content: Text('Demande envoyée : passe à l\'agence pour ton retrait.'),
        ),
      );
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final regles = espace.regles;
    final enCours = espace.retraitEnCours;
    final refus = espace.dernierRefus;
    final blanc85 = Colors.white.withValues(alpha: 0.85);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppColors.emerald, Color(0xFF047857)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(24),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.jaune,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: const Icon(
                  Icons.account_balance_wallet_rounded,
                  color: AppColors.ink,
                  size: 24,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  regles.gainInvitation > 0
                      ? 'Gagne ${_f(regles.gainInvitation)}\npar ami inscrit'
                      : 'Invite tes amis\nsur Sahel Academy',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 19,
                    height: 1.2,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Text(
            'Ma cagnotte',
            style: TextStyle(color: blanc85, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 2),
          // Solde animé : le montant monte à chaque ouverture.
          TweenAnimationBuilder<int>(
            tween: IntTween(begin: 0, end: espace.solde),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (context, valeur, _) => Text(
              _f(valeur),
              style: const TextStyle(
                color: Colors.white,
                fontSize: 40,
                fontWeight: FontWeight.w900,
                height: 1.1,
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            [
              '${espace.filleulsValides} ami${espace.filleulsValides > 1 ? 's' : ''} inscrit${espace.filleulsValides > 1 ? 's' : ''}',
              if (espace.filleulsEnAttente > 0)
                '${espace.filleulsEnAttente} en attente (profil à compléter)',
            ].join(' · '),
            style: TextStyle(fontSize: 12.5, color: blanc85),
          ),
          const SizedBox(height: 18),
          if (enCours != null)
            _Bandeau(
              icone: Icons.hourglass_top_rounded,
              texte:
                  'Retrait de ${_f(enCours.montant)} demandé. Passe le '
                  'récupérer à l\'agence Sahel Academy avec ton code '
                  '${espace.code}.',
            )
          else ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: espace.progression),
                duration: const Duration(milliseconds: 900),
                curve: Curves.easeOutCubic,
                builder: (context, v, _) => LinearProgressIndicator(
                  value: v,
                  minHeight: 10,
                  backgroundColor: Colors.white.withValues(alpha: 0.18),
                  valueColor: const AlwaysStoppedAnimation(AppColors.jaune),
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              espace.peutRetirer
                  ? 'Bravo ! Tu peux retirer ta cagnotte à l\'agence.'
                  : 'Plus que ${_f(espace.restantAvantRetrait)} pour retirer '
                        'à l\'agence (dès ${_f(regles.seuilRetrait)}).',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
            if (espace.peutRetirer) ...[
              const SizedBox(height: 14),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.jaune,
                    foregroundColor: AppColors.ink,
                    minimumSize: const Size.fromHeight(50),
                  ),
                  onPressed: () => _demanderRetrait(context),
                  icon: const Icon(Icons.payments_outlined),
                  label: const Text(
                    'Demander mon retrait',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ),
            ],
            if (refus != null) ...[
              const SizedBox(height: 12),
              _Bandeau(
                icone: Icons.info_outline_rounded,
                texte:
                    'Ta dernière demande de retrait a été refusée'
                    '${refus.note != null ? ' : ${refus.note}' : '.'}',
              ),
            ],
          ],
        ],
      ),
    );
  }
}

/// Message sur fond translucide, dans la carte verte.
class _Bandeau extends StatelessWidget {
  final IconData icone;
  final String texte;
  const _Bandeau({required this.icone, required this.texte});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icone, color: AppColors.jaune, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              texte,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 13.5,
                height: 1.35,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────
// Partenaire officiel
// ─────────────────────────────────────────

class _Partenaire extends StatelessWidget {
  final EspaceParrainage espace;
  const _Partenaire({required this.espace});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final commission = espace.regles.commissionPartenaire;
    final gainParFormation = commission > 0
        ? '${_f(commission)} (ou plus selon la formation)'
        : 'une commission';

    final titre = espace.partenaire
        ? 'Partenaire officiel de Sahel Academy'
        : 'Deviens partenaire officiel';
    final texte = espace.partenaire
        ? 'Invite des personnes à suivre une formation : tu gagnes '
              '$gainParFormation pour chaque ami inscrit à une formation.'
        : 'Dès ton premier retrait à l\'agence, tu deviens partenaire officiel '
              'et tu gagnes $gainParFormation chaque fois qu\'un ami invité '
              's\'inscrit à une formation.';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: espace.partenaire
                    ? AppColors.emeraldContainer
                    : AppColors.jauneContainer,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(
                espace.partenaire
                    ? Icons.verified_rounded
                    : Icons.handshake_outlined,
                color: espace.partenaire
                    ? AppColors.emerald
                    : AppColors.jauneFonce,
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titre,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    texte,
                    style: TextStyle(
                      color: scheme.outline,
                      fontSize: 13,
                      height: 1.35,
                    ),
                  ),
                  if (espace.partenaire && espace.gainsCommissions > 0) ...[
                    const SizedBox(height: 8),
                    Text(
                      '${_f(espace.gainsCommissions)} de commissions gagnées',
                      style: const TextStyle(
                        color: AppColors.emerald,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────
// Code + partage
// ─────────────────────────────────────────

class _CarteCode extends StatelessWidget {
  final EspaceParrainage espace;
  const _CarteCode({required this.espace});

  String get _message =>
      'Rejoins-moi sur Sahel Academy : formations, bourses et accompagnement 🎓\n\n'
      'Inscris-toi avec mon lien (ou mon code ${espace.code}) :\n👉 ${espace.lien}';

  Future<void> _copier(BuildContext context) async {
    await Clipboard.setData(ClipboardData(text: espace.lien));
    HapticFeedback.selectionClick();
    if (!context.mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Lien copié')));
  }

  Future<void> _whatsapp(BuildContext context) async {
    final messenger = ScaffoldMessenger.of(context);
    final url = Uri.parse(
      'https://wa.me/?text=${Uri.encodeComponent(_message)}',
    );
    final ok =
        await canLaunchUrl(url) &&
        await launchUrl(url, mode: LaunchMode.externalApplication);
    if (!ok) {
      messenger.showSnackBar(
        const SnackBar(content: Text('Impossible d\'ouvrir WhatsApp.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Ton code de parrainage',
              style: TextStyle(
                color: scheme.outline,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 10),
            InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => _copier(context),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 14,
                ),
                decoration: BoxDecoration(
                  color: AppColors.jauneContainer,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: AppColors.jaune.withValues(alpha: 0.6),
                    width: 1.5,
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        espace.code,
                        style: const TextStyle(
                          fontSize: 28,
                          letterSpacing: 6,
                          fontWeight: FontWeight.w900,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                    const Icon(Icons.link_rounded, color: AppColors.jauneFonce),
                    const SizedBox(width: 4),
                    const Text(
                      'Copier',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: AppColors.jauneFonce,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: couleurWhatsapp,
                      foregroundColor: Colors.white,
                    ),
                    onPressed: () => _whatsapp(context),
                    icon: const Icon(Icons.chat_bubble_outline_rounded),
                    label: const Text('WhatsApp'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () {
                      // ignore: deprecated_member_use
                      Share.share(_message, subject: 'Rejoins Sahel Academy');
                    },
                    icon: const Icon(Icons.share_outlined),
                    label: const Text('Partager'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────
// Saisie du code d'un parrain (comptes récents sans parrain)
// ─────────────────────────────────────────

class _SaisieCodeParrain extends StatefulWidget {
  const _SaisieCodeParrain();

  @override
  State<_SaisieCodeParrain> createState() => _SaisieCodeParrainState();
}

class _SaisieCodeParrainState extends State<_SaisieCodeParrain> {
  final _code = TextEditingController();
  bool _enCours = false;
  String? _erreur;

  @override
  void initState() {
    super.initState();
    CodeInvitation.lire().then((c) {
      if (c != null && mounted && _code.text.isEmpty) _code.text = c;
    });
  }

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _valider() async {
    final repo = context.read<ParrainageRepository>();
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _enCours = true;
      _erreur = null;
    });
    try {
      final parrain = await repo.rattacher(_code.text);
      messenger.showSnackBar(
        SnackBar(content: Text('C\'est noté : $parrain t\'a invité 🎉')),
      );
    } catch (e) {
      if (mounted) setState(() => _erreur = e.toString());
    } finally {
      if (mounted) setState(() => _enCours = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Quelqu\'un t\'a invité ?',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
            ),
            const SizedBox(height: 4),
            Text(
              'Saisis son code pour qu\'il soit récompensé. Possible une seule '
              'fois, dans les 7 jours après ton inscription.',
              style: TextStyle(color: scheme.outline, fontSize: 13),
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: TextField(
                    controller: _code,
                    textCapitalization: TextCapitalization.characters,
                    maxLength: 16,
                    decoration: InputDecoration(
                      hintText: 'Ex. K7M2QX',
                      counterText: '',
                      errorText: _erreur,
                      errorMaxLines: 3,
                      prefixIcon: const Icon(
                        Icons.confirmation_number_outlined,
                      ),
                    ),
                    onSubmitted: (_) => _valider(),
                  ),
                ),
                const SizedBox(width: 10),
                SizedBox(
                  height: 56,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 56),
                    ),
                    onPressed: _enCours ? null : _valider,
                    child: _enCours
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2.4,
                              color: Colors.white,
                            ),
                          )
                        : const Text('Valider'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────
// Historique de la cagnotte
// ─────────────────────────────────────────

class _Titre extends StatelessWidget {
  final String texte;
  final String? sousTitre;
  const _Titre(this.texte, {this.sousTitre});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            texte,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          if (sousTitre != null)
            Text(
              sousTitre!,
              style: TextStyle(
                fontSize: 13,
                color: Theme.of(context).colorScheme.outline,
              ),
            ),
        ],
      ),
    );
  }
}

class _Historique extends StatelessWidget {
  final EspaceParrainage espace;
  const _Historique({required this.espace});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Titre(
          'Mes gains',
          sousTitre: espace.totalRetire > 0
              ? '${_f(espace.totalRetire)} déjà retirés à l\'agence'
              : null,
        ),
        Card(
          child: Column(
            children: [
              for (final m in espace.mouvements.take(30))
                ListTile(
                  dense: true,
                  leading: Icon(
                    switch (m.type) {
                      TypeMouvement.invitation => Icons.groups_outlined,
                      TypeMouvement.commission => Icons.trending_up_rounded,
                      TypeMouvement.retrait => Icons.payments_outlined,
                    },
                    color: m.type == TypeMouvement.retrait
                        ? scheme.outline
                        : AppColors.emerald,
                  ),
                  title: Text(
                    m.libelle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: m.date == null ? null : Text(formatDate(m.date!)),
                  trailing: Text(
                    '${m.montant > 0 ? '+' : ''}${_f(m.montant)}',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: m.montant < 0 ? scheme.outline : AppColors.emerald,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

// ─────────────────────────────────────────
// Filleuls
// ─────────────────────────────────────────

class _Filleuls extends StatelessWidget {
  final EspaceParrainage espace;
  const _Filleuls({required this.espace});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Titre(
          'Mes amis invités',
          sousTitre:
              'Un ami compte dès qu\'il a renseigné son numéro de téléphone.',
        ),
        if (espace.filleuls.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                children: [
                  Icon(Icons.groups_outlined, size: 40, color: scheme.outline),
                  const SizedBox(height: 8),
                  Text(
                    'Personne pour l\'instant. Partage ton lien pour commencer !',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: scheme.outline),
                  ),
                ],
              ),
            ),
          )
        else
          Card(
            child: Column(
              children: [
                for (final f in espace.filleuls)
                  ListTile(
                    leading: CircleAvatar(
                      backgroundColor: AppColors.emeraldContainer,
                      foregroundColor: AppColors.emerald,
                      child: Text(
                        f.prenom.isEmpty ? '?' : f.prenom[0].toUpperCase(),
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                    title: Text(
                      f.prenom,
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    trailing: Text(
                      f.valide ? 'Inscrit' : 'Profil à compléter',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: f.valide ? AppColors.emerald : scheme.outline,
                      ),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}
