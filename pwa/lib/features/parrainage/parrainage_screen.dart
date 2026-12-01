import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/app_theme.dart';
import '../../data/repositories/parrainage_repository.dart';
import '../../models/parrainage.dart';
import '../../widgets/bouton_whatsapp.dart' show couleurWhatsapp;
import '../../widgets/erreur_chargement.dart';

// NB Shorebird : toutes les icônes de cet écran existent déjà dans la release
// 1.1.3+109. En ajouter une nouvelle modifierait la police d'icônes (asset)
// et empêcherait de livrer l'écran en patch.

/// Espace parrainage : code et lien d'invitation, progression vers le
/// prochain palier, cadeaux gagnés et filleuls.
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
            _EnTete(espace: espace),
            const SizedBox(height: 16),
            _CarteCode(espace: espace),
            if (espace.peutSaisirCode) ...[
              const SizedBox(height: 16),
              const _SaisieCodeParrain(),
            ],
            const SizedBox(height: 24),
            _Paliers(espace: espace),
            if (espace.recompenses.isNotEmpty) ...[
              const SizedBox(height: 24),
              _Cadeaux(recompenses: espace.recompenses),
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

// ─────────────────────────────────────────
// En-tête : compteur + progression
// ─────────────────────────────────────────

class _EnTete extends StatelessWidget {
  final EspaceParrainage espace;
  const _EnTete({required this.espace});

  @override
  Widget build(BuildContext context) {
    final prochain = espace.prochainPalier;
    final n = espace.filleulsValides;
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
                  Icons.card_giftcard,
                  color: AppColors.ink,
                  size: 24,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Text(
                  'Invite tes amis,\ngagne des cadeaux',
                  style: TextStyle(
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
          // Compteur animé : chaque ouverture fait monter le chiffre.
          TweenAnimationBuilder<int>(
            tween: IntTween(begin: 0, end: n),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (context, valeur, _) => Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: '$valeur',
                    style: const TextStyle(
                      fontSize: 44,
                      fontWeight: FontWeight.w900,
                      height: 1,
                    ),
                  ),
                  TextSpan(
                    text: n > 1 ? '  amis inscrits' : '  ami inscrit',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: Colors.white.withValues(alpha: 0.85),
                    ),
                  ),
                ],
              ),
              style: const TextStyle(color: Colors.white),
            ),
          ),
          if (espace.filleulsEnAttente > 0) ...[
            const SizedBox(height: 4),
            Text(
              '+ ${espace.filleulsEnAttente} en attente (profil à compléter)',
              style: TextStyle(
                fontSize: 12.5,
                color: Colors.white.withValues(alpha: 0.75),
              ),
            ),
          ],
          const SizedBox(height: 18),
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
            prochain == null
                ? (espace.paliers.isEmpty
                      ? 'Les cadeaux arrivent bientôt. Commence déjà à inviter !'
                      : 'Bravo, tu as atteint tous les paliers !')
                : 'Plus que ${espace.restantProchainPalier} pour gagner : ${prochain.titre}',
            style: const TextStyle(
              color: Colors.white,
              fontSize: 14,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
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
// Paliers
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

class _Paliers extends StatelessWidget {
  final EspaceParrainage espace;
  const _Paliers({required this.espace});

  @override
  Widget build(BuildContext context) {
    if (espace.paliers.isEmpty) return const SizedBox.shrink();
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Titre(
          'Les cadeaux à gagner',
          sousTitre:
              'Les paliers se cumulent : chaque palier atteint est gagné.',
        ),
        for (final p in espace.paliers)
          Card(
            margin: const EdgeInsets.only(bottom: 10),
            child: ListTile(
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 16,
                vertical: 6,
              ),
              leading: Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: p.atteint
                      ? AppColors.emeraldContainer
                      : scheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(
                  p.atteint ? Icons.check_circle_rounded : Icons.lock_rounded,
                  color: p.atteint ? AppColors.emerald : scheme.outline,
                ),
              ),
              title: Text(
                p.titre,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: Text(
                [
                  '${p.seuil} ami${p.seuil > 1 ? 's' : ''} inscrit${p.seuil > 1 ? 's' : ''}',
                  if (p.formationTitre != null) p.formationTitre!,
                  if (p.description != null) p.description!,
                ].join(' · '),
              ),
              isThreeLine: p.description != null,
            ),
          ),
      ],
    );
  }
}

// ─────────────────────────────────────────
// Cadeaux gagnés
// ─────────────────────────────────────────

class _Cadeaux extends StatelessWidget {
  final List<RecompenseParrainage> recompenses;
  const _Cadeaux({required this.recompenses});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Titre('Mes cadeaux'),
        for (final r in recompenses)
          Card(
            margin: const EdgeInsets.only(bottom: 10),
            child: ListTile(
              leading: const Icon(
                Icons.card_giftcard_outlined,
                color: AppColors.jauneFonce,
              ),
              title: Text(
                r.palier.titre,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: Text(switch (r.statut) {
                StatutRecompense.debloquee =>
                  'Gagné ! Notre équipe te contacte pour te le remettre.',
                StatutRecompense.remise => 'Cadeau remis',
                StatutRecompense.refusee => 'Non accordé',
              }),
              trailing: Icon(
                switch (r.statut) {
                  StatutRecompense.debloquee => Icons.hourglass_top_rounded,
                  StatutRecompense.remise => Icons.check_circle_rounded,
                  StatutRecompense.refusee => Icons.close_rounded,
                },
                color: r.statut == StatutRecompense.remise
                    ? AppColors.emerald
                    : Theme.of(context).colorScheme.outline,
              ),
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
