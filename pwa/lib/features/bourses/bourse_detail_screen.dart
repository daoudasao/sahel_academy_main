import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/admission_repository.dart';
import '../../data/repositories/bourse_repository.dart';
import '../../models/admission.dart';
import '../../models/bourse.dart';
import '../../widgets/erreur_chargement.dart';
import '../../widgets/photo_banniere.dart';
import '../../data/repositories/parrainage_repository.dart';

/// Page de détail d'une bourse, avec l'image en fond de header et un bouton
/// pour candidater. Charge le détail (avec ses champs) via [BourseRepository].
class BourseDetailScreen extends StatefulWidget {
  final String bourseId;

  const BourseDetailScreen({super.key, required this.bourseId});

  @override
  State<BourseDetailScreen> createState() => _BourseDetailScreenState();
}

class _BourseDetailScreenState extends State<BourseDetailScreen> {
  late Future<Bourse> _bourse;
  // Candidature déjà déposée par l'utilisateur (null s'il n'a pas postulé).
  late Future<Admission?> _candidature;

  @override
  void initState() {
    super.initState();
    _bourse = context.read<BourseRepository>().detail(
      widget.bourseId,
      forcer: true,
    );
    _candidature = context.read<AdmissionRepository>().maCandidatureBourse(
      widget.bourseId,
    );
  }

  void _reessayer() {
    setState(() {
      _bourse = context.read<BourseRepository>().detail(
        widget.bourseId,
        forcer: true,
      );
      _candidature = context.read<AdmissionRepository>().maCandidatureBourse(
        widget.bourseId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Bourse>(
      future: _bourse,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }
        if (snap.hasError) {
          return Scaffold(
            appBar: AppBar(),
            body: ErreurChargement(onRetry: _reessayer),
          );
        }
        return _contenu(context, snap.data!);
      },
    );
  }

  Widget _contenu(BuildContext context, Bourse bourse) {
    final scheme = Theme.of(context).colorScheme;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: PopScope(
        canPop: context.canPop(),
        onPopInvokedWithResult: (didPop, result) {
          if (!didPop) {
            context.go('/bourses');
          }
        },
        child: Scaffold(
          body: Column(
            children: [
              // ---- En-tête avec l'image en arrière-plan + Hero transition ----
              Stack(
                children: [
                  PhotoBanniere(
                    url: bourse.imageBanniere,
                    couleur: AppColors.emerald,
                    icone: Icons.volunteer_activism,
                    hauteur: 200,
                    heroTag: 'bourse-image-${bourse.id}',
                    overlays: const [
                      DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Colors.black54, Colors.black87],
                          ),
                        ),
                      ),
                    ],
                  ),
                  Positioned.fill(
                    child: SafeArea(
                      bottom: false,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                IconButton(
                                  icon: const Icon(Icons.arrow_back, color: Colors.white),
                                  onPressed: () {
                                    if (context.canPop()) {
                                      context.pop();
                                    } else {
                                      context.go('/bourses');
                                    }
                                  },
                                ),
                              const Text(
                                'Bourse',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 17,
                                  fontWeight: FontWeight.w800,
                                  shadows: [
                                    Shadow(color: Colors.black87, blurRadius: 8),
                                  ],
                                ),
                              ),
                              const Spacer(),
                              _BourseTag(fermee: !bourse.estOuverte),
                              IconButton(
                                icon: const Icon(Icons.share_outlined, color: Colors.white),
                                tooltip: 'Partager cette bourse',
                                onPressed: () async {
                                  // Lien avec le code de parrainage du partageur.
                                  final url = await context.read<ParrainageRepository>().lienAvecParrainage(
                                      'https://sahel-academy.com/app/bourse/${bourse.id}');
                                  final text = 'Découvrez la bourse "${bourse.titre}" sur Sahel Academy :\n\n👉 $url';
                                  // ignore: deprecated_member_use
                                  Share.share(text, subject: bourse.titre);
                                },
                              ),
                            ],
                          ),
                          const Spacer(),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  bourse.estOuverte ? 'BOURSE' : 'BOURSE CLÔTURÉE',
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.9),
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 1.2,
                                    shadows: const [
                                      Shadow(
                                        color: Colors.black87,
                                        blurRadius: 8,
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  bourse.titre,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 22,
                                    fontWeight: FontWeight.w800,
                                    height: 1.2,
                                    shadows: [
                                      Shadow(
                                        color: Colors.black87,
                                        blurRadius: 8,
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 12),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),

            // ---- Corps défilant ----
            Expanded(
              child: RefreshIndicator(
                onRefresh: () async {
                  _reessayer();
                  await _bourse;
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(20),
                  children: [
                    // Déjà postulé : le statut de la candidature passe en premier
                    FutureBuilder<Admission?>(
                      future: _candidature,
                      builder: (context, snap) {
                        final c = snap.data;
                        if (c == null) return const SizedBox.shrink();
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 20),
                          child: _CarteStatutCandidature(
                            candidature: c,
                            onTap: () => context.push(
                              '/bourse/${bourse.id}/resultat',
                            ),
                          ),
                        );
                      },
                    ),

                    // Bandeau statut
                    if (!bourse.estOuverte)
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: const Color(0xFFFCA5A5)),
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.lock_clock_rounded, color: Color(0xFFDC2626)),
                            SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Les candidatures pour cette bourse sont actuellement closes. Il n\'est plus possible de soumettre de dossier.',
                                style: TextStyle(
                                  color: Color(0xFF991B1B),
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13.5,
                                  height: 1.3,
                                ),
                              ),
                            ),
                          ],
                        ),
                      )
                    else
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppColors.emerald.withValues(alpha: 0.10),
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.volunteer_activism, color: AppColors.emerald),
                            SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Programme de bourse d\'études Sahel Academy.',
                                style: TextStyle(
                                  color: AppColors.emeraldDark,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 20),

                    // Dates importantes
                    if (bourse.dateLimite != null) ...[
                      Text(
                        'Date limite',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: scheme.onSurface,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          const Icon(Icons.event, color: AppColors.emerald, size: 20),
                          const SizedBox(width: 8),
                          Text(
                            formatDate(bourse.dateLimite!),
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                      const SizedBox(height: 20),
                    ],

                    // Description
                    if (bourse.description.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(
                        'À propos de cette bourse',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: scheme.onSurface,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        bourse.description,
                        style: TextStyle(
                          color: scheme.onSurfaceVariant,
                          height: 1.5,
                        ),
                      ),
                    ],
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
          ],
        ),
        bottomNavigationBar: _BarreCandidature(
          key: ObjectKey(_candidature),
          bourse: bourse,
          candidature: _candidature,
        ),
      ),
    ),
  );
  }
}


/// Barre fixe en bas avec le bouton de candidature.
class _BarreCandidature extends StatefulWidget {
  final Bourse bourse;
  final Future<Admission?> candidature;
  const _BarreCandidature({
    super.key,
    required this.bourse,
    required this.candidature,
  });

  @override
  State<_BarreCandidature> createState() => _BarreCandidatureState();
}

class _BarreCandidatureState extends State<_BarreCandidature> {
  bool _dejaPostule = false;
  bool _chargement = true;

  @override
  void initState() {
    super.initState();
    _verifier();
  }

  Future<void> _verifier() async {
    try {
      final candidature = await widget.candidature;
      if (mounted) {
        setState(() {
          _dejaPostule = candidature != null;
          _chargement = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _chargement = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final ouverte = widget.bourse.estOuverte;

    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      decoration: BoxDecoration(
        color: scheme.surface,
        border: Border(top: BorderSide(color: scheme.outlineVariant)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_chargement)
              const SizedBox(
                height: 48,
                child: Center(
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              )
            else if (_dejaPostule)
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: () =>
                      context.push('/bourse/${widget.bourse.id}/resultat'),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(50),
                    backgroundColor: AppColors.jauneFonce,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  icon: const Icon(Icons.assignment_turned_in),
                  label: const Text(
                    'Voir ma candidature',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
              )
            else
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: ouverte
                      ? () => context.push('/postuler/${widget.bourse.id}')
                      : null,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(52),
                    disabledBackgroundColor: const Color(0xFFCBD5E1),
                    disabledForegroundColor: const Color(0xFF64748B),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  icon: Icon(ouverte ? Icons.volunteer_activism : Icons.lock_clock_rounded),
                  label: Text(
                    ouverte ? 'Candidater à la bourse' : 'Candidatures fermées',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Carte affichée en haut du détail quand l'utilisateur a déjà postulé :
/// montre directement le statut de sa candidature.
class _CarteStatutCandidature extends StatelessWidget {
  final Admission candidature;
  final VoidCallback onTap;

  const _CarteStatutCandidature({
    required this.candidature,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final (couleur, icone, titre, description) = switch (candidature.statut) {
      StatutAdmission.admis => (
        AppColors.emerald,
        Icons.verified_rounded,
        'Admis(e) 🎉',
        'Félicitations ! Votre candidature a été retenue par la commission.',
      ),
      StatutAdmission.enAttente => (
        const Color(0xFFD97706),
        Icons.hourglass_top_rounded,
        'Candidature en cours d\'examen',
        'Vous avez déjà postulé à cette bourse. Votre dossier est en cours d\'évaluation.',
      ),
      StatutAdmission.refuse => (
        const Color(0xFF64748B),
        Icons.info_outline_rounded,
        'Non retenu(e)',
        'Votre dossier n\'a malheureusement pas été retenu pour cette session.',
      ),
    };

    return Material(
      color: couleur.withValues(alpha: 0.10),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: couleur.withValues(alpha: 0.35)),
          ),
          child: Row(
            children: [
              Icon(icone, color: couleur, size: 32),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      titre,
                      style: TextStyle(
                        color: couleur,
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      description,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                        fontSize: 12.5,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(Icons.chevron_right_rounded, color: couleur),
            ],
          ),
        ),
      ),
    );
  }
}

/// Étiquette "Bourse" ou "Bourse clôturée" affichée dans le header.
class _BourseTag extends StatelessWidget {
  final bool fermee;

  const _BourseTag({this.fermee = false});

  @override
  Widget build(BuildContext context) {
    if (fermee) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: const Color(0xFF1E293B),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: Colors.white30, width: 0.8),
        ),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.lock_clock_outlined, size: 14, color: Colors.white),
            SizedBox(width: 4),
            Text(
              'Bourse clôturée',
              style: TextStyle(
                color: Colors.white,
                fontSize: 12,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: const Color(0xFFEAB308),
        borderRadius: BorderRadius.circular(20),
      ),
      child: const Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.volunteer_activism, size: 14, color: Color(0xFF3A2E00)),
          SizedBox(width: 4),
          Text(
            'Bourse',
            style: TextStyle(
              color: Color(0xFF3A2E00),
              fontSize: 12,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}
