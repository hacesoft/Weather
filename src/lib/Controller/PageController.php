<?php

// Registrace metadat pro stránku Počasí.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Controller;

use OCA\HcWeather\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IConfig;

class PageController extends Controller {
    /**
     * Připraví controller stránky aplikace.
     * Vstupy: $oRequest, $oConfig — HTTP požadavek a konfigurace.
     * Výstup: instance controlleru.
     * Vedlejší účinky: inicializuje rodičovský controller.
     */
    public function __construct(
        IRequest $oRequest,
        private readonly IConfig $oConfig,
    ) {
        parent::__construct(Application::APP_ID, $oRequest);
    }

    /**
     * Vytvoří stránku Počasí a doplní její metadata.
     * Vstupy: žádné.
     * Výstup: TemplateResponse se šablonou, verzí a údaji Core.
     * Vedlejší účinky: čte konfiguraci a manifest Core.
     */
    #[NoAdminRequired]
    #[NoCSRFRequired]
    public function index(): TemplateResponse {
        $aContract = Application::coreContract();
        $sRequiredCoreVersion = (string)$aContract['requiredVersion'];
        $nRequiredCoreApiVersion = (int)($aContract['requiredApiVersion'] ?? 1);
        $sCoreDownloadUrl = (string)($aContract['downloadUrl'] ?? 'https://github.com/hacesoft/core/tree/HEAD/release');

        $oResponse = new TemplateResponse(Application::APP_ID, 'main', [
            'version' => Application::installedVersion($this->oConfig),
            'requiredCoreVersion' => $sRequiredCoreVersion,
            'requiredCoreApiVersion' => $nRequiredCoreApiVersion,
            'coreDownloadUrl' => $sCoreDownloadUrl,
        ]);
        return $oResponse;
    }
}
