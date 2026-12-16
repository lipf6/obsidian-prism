const REASON_GROUPS = Object.freeze({
  dlc_files_locked: 'locked',
  dlc_untrusted_engine_binary: 'untrusted',
  dlc_untrusted_ui_addon: 'untrusted',
  dlc_disallowed_extension: 'extension',
  dlc_static_security_failed: 'security',
  dlc_undeclared_file: 'undeclared',
  dlc_integrity_missing: 'integrity',
  dlc_integrity_failed: 'integrity',
  dlc_unknown_kind: 'kind',
});

const WORDS = Object.freeze({
  'zh-CN': {
    failed: (id) => `DLC ${id} 操作失败`, locked: '文件仍被运行中的进程占用', untrusted: '引擎包或原生文件未通过签核校验', extension: '包内文件扩展名不在该类型的许可列表中', security: '包内内容未通过静态安全检查', undeclared: '包内含有完整性清单未声明的文件', integrity: '完整性清单缺失或文件校验失败', kind: '清单中的包类型未注册',
    action: '停止相关运行进程后重试，或检查包来源与目录权限',
  },
  'zh-TW': {
    failed: (id) => `DLC ${id} 操作失敗`, locked: '檔案仍被執行中的程序占用', untrusted: '引擎套件或原生檔案未通過簽核驗證', extension: '套件檔案副檔名不在該類型的允許清單中', security: '套件內容未通過靜態安全檢查', undeclared: '套件含有完整性清單未宣告的檔案', integrity: '完整性清單缺失或檔案驗證失敗', kind: '清單中的套件類型未註冊',
    action: '停止相關執行程序後重試，或檢查套件來源與目錄權限',
  },
  en: {
    failed: (id) => `DLC ${id} operation failed`, locked: 'Files are still locked by a running process', untrusted: 'The engine pack or a native file failed signature verification', extension: 'A file extension is not allowed for this package kind', security: 'Package content failed the static security scan', undeclared: 'The package contains a file missing from its integrity list', integrity: 'The integrity list is missing or a file failed verification', kind: 'The package kind is not registered',
    action: 'Stop the related process and retry, or check the package source and directory permissions',
  },
  ja: {
    failed: (id) => `DLC ${id} の処理に失敗しました`, locked: '実行中のプロセスがファイルを使用しています', untrusted: 'エンジンパックまたはネイティブファイルの署名を確認できません', extension: 'このパッケージ種別では許可されていない拡張子です', security: 'パッケージ内容が静的セキュリティ検査に失敗しました', undeclared: '完全性リストにないファイルが含まれています', integrity: '完全性リストがないか、ファイル検証に失敗しました', kind: '登録されていないパッケージ種別です',
    action: '関連プロセスを停止して再試行するか、配布元とフォルダー権限を確認してください',
  },
  ko: {
    failed: (id) => `DLC ${id} 작업에 실패했습니다`, locked: '실행 중인 프로세스가 파일을 사용 중입니다', untrusted: '엔진 패키지 또는 네이티브 파일의 서명을 확인하지 못했습니다', extension: '이 패키지 종류에서 허용하지 않는 파일 확장자입니다', security: '패키지 내용이 정적 보안 검사를 통과하지 못했습니다', undeclared: '무결성 목록에 없는 파일이 패키지에 포함되어 있습니다', integrity: '무결성 목록이 없거나 파일 검증에 실패했습니다', kind: '등록되지 않은 패키지 종류입니다',
    action: '관련 프로세스를 중지한 뒤 다시 시도하거나 패키지 출처와 폴더 권한을 확인하세요',
  },
  es: {
    failed: (id) => `La operación del DLC ${id} ha fallado`, locked: 'Un proceso en ejecución mantiene los archivos bloqueados', untrusted: 'El paquete del motor o un archivo nativo no tiene una firma válida', extension: 'La extensión no está permitida para este tipo de paquete', security: 'El contenido no superó el análisis de seguridad estático', undeclared: 'El paquete contiene un archivo ausente de la lista de integridad', integrity: 'Falta la lista de integridad o falla la verificación de un archivo', kind: 'El tipo de paquete no está registrado',
    action: 'Detén el proceso relacionado y vuelve a intentarlo, o revisa el origen del paquete y los permisos',
  },
  fr: {
    failed: (id) => `Échec de l’opération du DLC ${id}`, locked: 'Un processus en cours utilise encore les fichiers', untrusted: 'Le paquet moteur ou un fichier natif a une signature invalide', extension: 'Cette extension est interdite pour ce type de paquet', security: 'Le contenu a échoué au contrôle de sécurité statique', undeclared: 'Le paquet contient un fichier absent de la liste d’intégrité', integrity: 'La liste d’intégrité manque ou un fichier a échoué à la vérification', kind: 'Le type de paquet n’est pas enregistré',
    action: 'Arrête le processus concerné puis réessaie, ou vérifie la source du paquet et les permissions',
  },
  de: {
    failed: (id) => `Der DLC-Vorgang ${id} ist fehlgeschlagen`, locked: 'Ein laufender Prozess verwendet die Dateien noch', untrusted: 'Das Engine-Paket oder eine native Datei hat keine gültige Signatur', extension: 'Diese Dateiendung ist für diesen Pakettyp nicht erlaubt', security: 'Der Inhalt hat die statische Sicherheitsprüfung nicht bestanden', undeclared: 'Das Paket enthält eine Datei ohne Eintrag in der Integritätsliste', integrity: 'Die Integritätsliste fehlt oder eine Datei konnte nicht verifiziert werden', kind: 'Der Pakettyp ist nicht registriert',
    action: 'Beende den zugehörigen Prozess und versuche es erneut oder prüfe Quelle und Ordnerrechte',
  },
  tr: {
    failed: (id) => `${id} DLC işlemi başarısız oldu`, locked: 'Çalışan bir süreç dosyaları kullanıyor', untrusted: 'Motor paketi veya yerel dosyanın imzası doğrulanamadı', extension: 'Bu paket türü için dosya uzantısı izinli değil', security: 'Paket içeriği statik güvenlik taramasını geçemedi', undeclared: 'Paket bütünlük listesinde bulunmayan bir dosya içeriyor', integrity: 'Bütünlük listesi eksik veya dosya doğrulaması başarısız', kind: 'Paket türü kayıtlı değil',
    action: 'İlgili süreci durdurup yeniden deneyin veya paket kaynağını ve klasör izinlerini denetleyin',
  },
  vi: {
    failed: (id) => `Thao tác DLC ${id} thất bại`, locked: 'Tệp vẫn đang bị khóa bởi một tiến trình đang chạy', untrusted: 'Gói engine hoặc tệp gốc không vượt qua xác minh chữ ký', extension: 'Phần mở rộng tệp không được phép cho loại gói này', security: 'Nội dung gói không vượt qua kiểm tra bảo mật tĩnh', undeclared: 'Gói chứa tệp không có trong danh sách toàn vẹn', integrity: 'Thiếu danh sách toàn vẹn hoặc xác minh tệp thất bại', kind: 'Loại gói chưa được đăng ký',
    action: 'Dừng tiến trình liên quan rồi thử lại, hoặc kiểm tra nguồn gói và quyền thư mục',
  },
  'pt-BR': {
    failed: (id) => `Falha na operação do DLC ${id}`, locked: 'Os arquivos ainda estão em uso por um processo em execução', untrusted: 'O pacote do motor ou arquivo nativo falhou na verificação de assinatura', extension: 'Uma extensão de arquivo não é permitida para este tipo de pacote', security: 'O conteúdo do pacote falhou na verificação estática de segurança', undeclared: 'O pacote contém um arquivo ausente da lista de integridade', integrity: 'A lista de integridade está ausente ou um arquivo falhou na verificação', kind: 'O tipo de pacote não está registrado',
    action: 'Pare o processo relacionado e tente novamente, ou verifique a origem do pacote e as permissões da pasta',
  },
});

export function humanError(code, id, locale = 'en') {
  const words = WORDS[locale] || WORDS.en;
  const reason = words[REASON_GROUPS[String(code)] || 'integrity'];
  const what = words.failed(String(id || 'package'));
  const action = words.action;
  return { what, why: reason, action, message: `${what}. ${reason}. ${action}.` };
}
