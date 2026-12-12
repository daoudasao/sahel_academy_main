import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../core/api/api_client.dart';
import '../../core/utils/safe_change_notifier.dart';
import '../../models/parrainage.dart';

/// Code d'un lien d'invitation ouvert avant d'avoir un compte (ou avant de
/// l'avoir rattaché). Gardé sur l'appareil pour préremplir le champ « Code de
/// parrainage » à l'inscription, même si l'app est relancée entre-temps.
///
/// Statique : le routeur le renseigne sans accès au `BuildContext`.
class CodeInvitation {
  CodeInvitation._();

  static const _cle = 'sa_code_parrainage';
  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  static String? _code;
  static bool _lu = false;

  /// Format accepté par le backend (lettres et chiffres, 4 à 16).
  static final _format = RegExp(r'^[A-Za-z0-9]{4,16}$');

  static String? normaliser(String? brut) {
    final c = brut?.trim().toUpperCase() ?? '';
    return _format.hasMatch(c) ? c : null;
  }

  static Future<String?> lire() async {
    if (!_lu) {
      try {
        _code = await _storage.read(key: _cle);
      } catch (_) {
        // Stockage indisponible : on garde la valeur en mémoire seulement.
      }
      _lu = true;
    }
    return _code;
  }

  static Future<void> memoriser(String code) async {
    final c = normaliser(code);
    if (c == null) return;
    _code = c;
    _lu = true;
    try {
      await _storage.write(key: _cle, value: c);
    } catch (_) {}
  }

  static Future<void> effacer() async {
    _code = null;
    _lu = true;
    try {
      await _storage.delete(key: _cle);
    } catch (_) {}
  }
}

/// Espace parrainage de l'utilisateur connecté (`/affiliation`).
class ParrainageRepository extends ChangeNotifier with SafeChangeNotifier {
  final ApiClient _api = ApiClient.instance;

  EspaceParrainage? _espace;
  bool _enChargement = false;
  String? _erreur;

  EspaceParrainage? get espace => _espace;
  bool get enChargement => _enChargement;
  String? get erreur => _erreur;

  Future<void> charger({bool forcer = false}) async {
    if (_enChargement || (_espace != null && !forcer)) return;
    _enChargement = true;
    _erreur = null;
    notifyListeners();
    try {
      final data = await _api.get('/affiliation/me');
      _espace = EspaceParrainage.fromJson(
        Map<String, dynamic>.from(data as Map),
      );
    } catch (e) {
      _erreur = e.toString();
    } finally {
      _enChargement = false;
      notifyListeners();
    }
  }

  /// Demande le retrait de toute la cagnotte, à récupérer à l'agence.
  /// Lève une [ApiException] avec un message lisible en cas de refus
  /// (seuil non atteint, demande déjà en cours…).
  Future<void> demanderRetrait() async {
    await _api.post('/affiliation/me/retraits', const <String, dynamic>{});
    await charger(forcer: true);
  }

  /// Ajoute le code de parrainage de l'utilisateur (`?ref=CODE`) à un lien
  /// partagé (bourse, formation, publication) : une inscription faite depuis
  /// ce lien est comptée pour lui. Sans code disponible (hors ligne…), le lien
  /// est partagé tel quel.
  Future<String> lienAvecParrainage(String url) async {
    if (_espace == null) {
      try {
        await charger().timeout(const Duration(seconds: 4));
      } catch (_) {}
    }
    final code = _espace?.code;
    if (code == null || code.isEmpty) return url;
    final uri = Uri.parse(url);
    return uri
        .replace(queryParameters: {...uri.queryParameters, 'ref': code})
        .toString();
  }

  /// Prénom du parrain si le code existe, sinon null (route publique).
  Future<String?> verifierCode(String code) async {
    final c = CodeInvitation.normaliser(code);
    if (c == null) return null;
    final data = await _api.get('/affiliation/code/$c');
    if (data is Map && data['valide'] == true) {
      return data['prenom']?.toString() ?? '';
    }
    return null;
  }

  /// Rattache le compte connecté au parrain du [code]. Renvoie son prénom.
  /// Lève une [ApiException] avec un message lisible en cas de refus.
  Future<String> rattacher(String code) async {
    final c = CodeInvitation.normaliser(code);
    if (c == null) {
      throw const ApiException(400, 'Code de parrainage invalide.');
    }
    final data = await _api.post('/affiliation/rattacher', {'code': c});
    await CodeInvitation.effacer();
    await charger(forcer: true);
    return data is Map ? '${data['parrain'] ?? ''}' : '';
  }

  /// Après une connexion : si un lien d'invitation a été ouvert, tente le
  /// rattachement en silence (un refus — code périmé, compte trop ancien,
  /// parrain déjà défini — ne doit pas gêner l'utilisateur).
  Future<String?> rattacherCodeEnAttente() async {
    final code = await CodeInvitation.lire();
    if (code == null) return null;
    try {
      return await rattacher(code);
    } on ApiException catch (e) {
      // 0 = hors ligne : on réessaiera plus tard.
      if (e.statusCode != 0) await CodeInvitation.effacer();
      return null;
    }
  }

  /// Utilisateur déjà connecté qui ouvre un lien avec un code : tentative de
  /// rattachement en arrière-plan. Le serveur refuse ce qui n'est pas permis
  /// (compte de plus de 7 jours, parrain déjà défini, son propre code…) ; le
  /// code est alors oublié.
  static Future<void> rattacherEnArrierePlan() async {
    final code = await CodeInvitation.lire();
    if (code == null) return;
    try {
      await ApiClient.instance.post('/affiliation/rattacher', {'code': code});
      await CodeInvitation.effacer();
    } on ApiException catch (e) {
      if (e.statusCode != 0) await CodeInvitation.effacer();
    } catch (_) {}
  }

  /// Ouverture d'un lien d'invitation (statistiques du dashboard).
  static Future<void> enregistrerClic(String code) async {
    final c = CodeInvitation.normaliser(code);
    if (c == null) return;
    final plateforme = kIsWeb
        ? 'web'
        : defaultTargetPlatform == TargetPlatform.iOS
        ? 'ios'
        : 'android';
    try {
      await ApiClient.instance.post('/affiliation/clics', {
        'code': c,
        'plateforme': plateforme,
      });
    } catch (_) {}
  }
}
