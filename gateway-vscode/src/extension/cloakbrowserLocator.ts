import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

import { expandHomePath } from './isolatedBrowserProfiles';

function getConfiguredCloakbrowserPath(): string | null {
    const configuredPath = vscode.workspace
        .getConfiguration('webcodeGateway')
        .get<string>('isolatedCloakbrowser.executablePath')
        ?.trim();

    return configuredPath === undefined || configuredPath === '' ? null : configuredPath;
}

export function getInvalidConfiguredCloakbrowserPath(): string | null {
    const configuredPath = getConfiguredCloakbrowserPath();
    if (!configuredPath) {
        return null;
    }

    const expandedPath = expandHomePath(configuredPath);
    if (path.isAbsolute(expandedPath) && !fs.existsSync(expandedPath)) {
        return configuredPath;
    }

    return null;
}

// Deliberately no bare PATH fallback (e.g. chrome.exe): it would silently launch regular Chrome.
export function getCloakbrowserCandidatePaths(platform: NodeJS.Platform): Array<string | null | undefined> {
    return [
        getConfiguredCloakbrowserPath(),
        process.env.WEBCODE_CLOAKBROWSER_PATH,
        process.env.CLOAKBROWSER_PATH,
        ...findInstalledCloakbrowserExecutables(platform)
    ];
}

// CloakBrowser keeps downloaded builds in ~/.cloakbrowser/chromium-<version>/; newest version first.
function findInstalledCloakbrowserExecutables(platform: NodeJS.Platform): string[] {
    const cacheRoot = path.join(os.homedir(), '.cloakbrowser');
    let versionDirs: string[];
    try {
        versionDirs = fs.readdirSync(cacheRoot, { withFileTypes: true })
            .filter(entry => entry.isDirectory() && /^chromium-\d/.test(entry.name))
            .map(entry => entry.name);
    } catch {
        return [];
    }

    const relativeExecutables = platform === 'win32'
        ? [['chrome.exe']]
        : platform === 'darwin'
            ? [['Chromium.app', 'Contents', 'MacOS', 'Chromium'], ['chrome']]
            : [['chrome']];

    return versionDirs
        .sort(compareVersionDirNamesDescending)
        .flatMap(dirName => relativeExecutables.map(parts => path.join(cacheRoot, dirName, ...parts)));
}

function compareVersionDirNamesDescending(left: string, right: string): number {
    const leftParts = left.match(/\d+/g)?.map(Number) ?? [];
    const rightParts = right.match(/\d+/g)?.map(Number) ?? [];
    const length = Math.max(leftParts.length, rightParts.length);
    for (let index = 0; index < length; index += 1) {
        const difference = (rightParts[index] ?? 0) - (leftParts[index] ?? 0);
        if (difference !== 0) {
            return difference;
        }
    }
    return 0;
}
