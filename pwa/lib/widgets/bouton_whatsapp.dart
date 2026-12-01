import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/repositories/parametres_repository.dart';

/// Vert officiel de WhatsApp.
const couleurWhatsapp = Color(0xFF25D366);

/// Ouvre WhatsApp vers le numéro du service client (configuré une seule fois
/// dans le dashboard › Paramètres, lu via `GET /parametres`), avec un
/// message pré-rempli facultatif.
Future<void> ouvrirWhatsappSupport(
  BuildContext context, {
  String? message,
}) async {
  final messenger = ScaffoldMessenger.of(context);
  final lien = await context.read<ParametresRepository>().lienWhatsapp();
  final texte = message?.trim() ?? '';
  final url = Uri.parse(
    texte.isEmpty ? lien : '$lien?text=${Uri.encodeComponent(texte)}',
  );
  final ouvert =
      await canLaunchUrl(url) &&
      await launchUrl(url, mode: LaunchMode.externalApplication);
  if (!ouvert) {
    messenger.showSnackBar(
      const SnackBar(content: Text('Impossible d\'ouvrir WhatsApp.')),
    );
  }
}

/// Bouton vert « Contactez-nous sur WhatsApp ».
///
/// NB Shorebird : l'icône `chat_bubble_outline_rounded` est déjà présente
/// dans la release 1.1.3+109 ; en changer ajouterait un glyphe à la police
/// d'icônes (asset) et empêcherait de livrer ce code en patch.
class BoutonWhatsapp extends StatelessWidget {
  const BoutonWhatsapp({
    super.key,
    this.message,
    this.label = 'Contactez-nous sur WhatsApp',
    this.compact = false,
  });

  /// Message pré-rempli dans WhatsApp (facultatif).
  final String? message;
  final String label;

  /// Version réduite (dans une bulle de discussion).
  final bool compact;

  @override
  Widget build(BuildContext context) {
    return FilledButton.icon(
      onPressed: () => ouvrirWhatsappSupport(context, message: message),
      style: FilledButton.styleFrom(
        backgroundColor: couleurWhatsapp,
        foregroundColor: Colors.white,
        minimumSize: Size.fromHeight(compact ? 40 : 54),
        padding: EdgeInsets.symmetric(horizontal: compact ? 12 : 16),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(compact ? 12 : 16),
        ),
      ),
      icon: Icon(Icons.chat_bubble_outline_rounded, size: compact ? 18 : 22),
      label: Text(
        label,
        style: TextStyle(
          fontSize: compact ? 13 : 15,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}
