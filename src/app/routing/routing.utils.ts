import { signal, WritableSignal } from '@angular/core';

export type PathPattern<T1 extends string, T2 extends string> = {
  // The path pattern; of the form: ['view', ':viewId', 'member',
  // ':memberId'] Where anything starting with ":" is a variable.
  pathParts: string[];

  // Used for managing the names of pathPatterns and their possible types.
  pathVars: {
    [key in T1]: string;
  };

  // Possible URL parameter keys. The stuff of the form:
  // url?key=value&key2=value2 etc (this is just the keys)
  urlParams: {
    [key in T2]: string;
  };
};

// The main type for specifing path patterns in a router.
export type PathPatterns = {
  // A unique identifier/name for each path-pattern.
  [patternId: string]: PathPattern<string, string>;
};

// Small class to hold a type from a string literal.
export class NamedVar<T extends string> {
  constructor(public literal: T) {}
}

// Make URL parameters, creating a narrow appropriate type based on the strings
// in the given list.
export function makeUrlParams<T extends string>(
  urlParamNames: T[]
): {
  [key in T]: string;
} {
  const urlParams: { [key in T]: string } = {} as { [key in T]: string };
  for (const urlParamName of urlParamNames) {
    urlParams[urlParamName] = '';
  }
  return urlParams;
}

// A URL param definition: either a plain string name (default='') or an
// object with a name and a non-empty default value.
export type UrlParamDef<T extends string> = T | { name: T; default: string };

// Add URL params to a PathPattern that doesn't have them.
// Accepts plain strings (default '') or { name, default } objects.
//
//   addUrlParams(pattern, ['q', 'tab'])
//   addUrlParams(pattern, ['q', { name: 'sortDir', default: 'asc' }])
export function addUrlParams<
  P1 extends string,
  U1 extends string,
  U2 extends string
>(
  pathPattern: PathPattern<P1, U1>,
  urlParamDefs: UrlParamDef<U2>[]
): PathPattern<P1, U1 | U2> {
  const newPathPattern: PathPattern<P1, U1 | U2> = {
    ...(pathPattern as PathPattern<P1, U1 | U2>),
  };
  newPathPattern.urlParams = { ...newPathPattern.urlParams };
  for (const def of urlParamDefs) {
    if (typeof def === 'string') {
      newPathPattern.urlParams[def] = '';
    } else {
      newPathPattern.urlParams[def.name] = def.default;
    }
  }
  return newPathPattern;
}

// type UrlParamsPatternMakerFn<T1 extends string, T2 extends string> = (
//   names: T2[]
// ) => {
//   pathParts: string[];
//   pathVars: { [key in T1]: string };
//   urlParams: { [key in T2]: string };
// };

// Typing aid to get the right type from multiple NamedVar arguments.
type TemplateArgName<T> = T extends NamedVar<infer Hs> ? Hs : never;

/**
 * Helper functions to make pathPattern using string interpretation:
 * pathPattern`foo/${pv('x')}/bar/${y}` ==>
 * pathVars: { x: '', y: '' }
 * pathParts: ['foo', ':x', 'bar', ':y']
 */
export function pv<T extends string>(s: T): NamedVar<T> {
  return new NamedVar<T>(s);
}
export function pathPattern<Args extends NamedVar<any>[]>(
  strings: TemplateStringsArray,
  ...args: Args
): // : UrlParamsPatternMakerFn<TemplateArgName<(typeof args)[number]>, T2>
PathPattern<TemplateArgName<(typeof args)[number]>, never> {
  const varSet = new Set<TemplateArgName<(typeof args)[number]>>();
  args.forEach((a) => {
    varSet.add(a.literal as TemplateArgName<(typeof args)[number]>);
  });

  const pathVars = {} as {
    [key in TemplateArgName<(typeof args)[number]>]: string;
  };
  for (const v of varSet) {
    pathVars[v] = '';
  }

  const pathParts = strings
    .map((s, i) => {
      if (i >= args.length) {
        return s;
      }
      const a = args[i];
      return s + ':' + a.literal;
    })
    .join('')
    .split('/');

  // TODO: consider if this could work: it would avoid needing outside wrapper
  // for addUrlParams.
  //
  // function pathPatternFromUrlParamNamesFn<T2 extends string>(names: T2[]) {
  //   return {
  //     pathParts,
  //     pathVars,
  //     urlParams: makeUrlParams(names) as { [key in T2]: string },
  //   };
  // }
  // return pathPatternFromUrlParamNamesFn;
  return { pathParts, pathVars, urlParams: {} };
}

// // All URL params for each PathPattern.
// export function urlParamsOfPathPatterns(patterns: PathPatterns): {
//   [pathId: string]: { [urlParamKey: string]: string };
// } {
//   const patternUrlParams: {
//     [pathId: string]: { [urlParamKey: string]: string };
//   } = {};
//   for (const pathId of Object.keys(patterns)) {
//     patternUrlParams[pathId] = {};
//     for (const urlParamKey of Object.keys(patterns[pathId].urlParams)) {
//       patternUrlParams[pathId][urlParamKey] = '';
//     }
//   }
//   return patternUrlParams;
// }

// // All Path Params for each PathPattern.
// export function pathParamsOfPathPatterns(pathPatterns: PathPatterns): {
//   [pathId: string]: { [pathParamKey: string]: string };
// } {
//   const patternPathParams: {
//     [pathId: string]: { [urlParamKey: string]: string };
//   } = {};
//   for (const pathId of Object.keys(pathPatterns)) {
//     patternPathParams[pathId] = {};
//     for (const pathParamKey of Object.keys(pathPatterns[pathId].pathVars)) {
//       patternPathParams[pathId][pathParamKey] = '';
//     }
//   }
//   return patternPathParams;
// }

// Returns any remaining invalid substitutions.
// When a param is absent from the URL, it is reset to its default value
// (from the pattern definition) rather than always ''.
export function updateSignalsFromSubsts(
  substs: { [key: string]: string },
  signals: { [key: string]: WritableSignal<string> },
  defaults?: { [key: string]: string },
): { [key: string]: string } {
  for (const key of Object.keys(signals)) {
    if (substs[key]) {
      signals[key].set(substs[key]);
    } else {
      signals[key].set(defaults?.[key] ?? '');
    }
    delete substs[key];
  }
  // The remaining invalid substitutions
  return substs;
}

export type PathVarSignals<T extends PathPattern<string, string>> = {
  [key in keyof T['pathVars']]: WritableSignal<string>;
};

export type UrlParamSignals<T extends PathPattern<string, string>> = {
  [key in keyof T['urlParams']]: WritableSignal<string>;
};

export type PathVarNames<T extends PathPattern<string, string>> =
  keyof T['pathVars'] & string;

export type UrlParamNames<T extends PathPattern<string, string>> =
  keyof T['urlParams'] & string;

export class PatternSignals<PathVars extends string, UrlParams extends string> {
  pathVars: { [key in PathVars]: WritableSignal<string> };
  urlParams: { [key in UrlParams]: WritableSignal<string> };
  // Stored defaults so the routing service can skip writing default values to the URL.
  urlParamDefaults: { [key: string]: string };

  constructor(pattern: PathPattern<PathVars, UrlParams>) {
    this.pathVars = {} as {
      [key in PathVars]: WritableSignal<string>;
    };
    for (const key of Object.keys(pattern.pathVars)) {
      const typedKey = key as PathVars;
      this.pathVars[typedKey] = signal(pattern.pathVars[typedKey]);
    }

    pattern.urlParams ??= {} as { [key in UrlParams]: string };
    this.urlParamDefaults = {};
    this.urlParams = {} as {
      [key in UrlParams]: WritableSignal<string>;
    };
    for (const key of Object.keys(pattern.urlParams)) {
      const typedKey = key as UrlParams;
      this.urlParamDefaults[key] = pattern.urlParams[typedKey];
      this.urlParams[typedKey] = signal(pattern.urlParams[typedKey]);
    }
  }
}

// export function validatePaths(
//   paths: string[],
//   signals: { [key: string]: WritableSignal<string> }
// ) {
//   for (const path of paths) {
//     const pathParts = path.split('/');
//     for (const part of pathParts) {
//       if (part.startsWith(':')) {
//         const paramName = part.substring(1);
//         if (!signals[paramName]) {
//           throw new Error(
//             `Path parameter "${paramName}" does not have a corresponding signal.`
//           );
//         }
//       }
//     }
//   }
// }

export function parseUrlParams(hash: string): {
  preParamUrl: string;
  urlParams: { [key: string]: string };
} {
  const [preParamUrl, urlParamsString] = hash.split('?');
  const urlParams: { [key: string]: string } = {};
  if (urlParamsString) {
    const params = new URLSearchParams(urlParamsString);
    params.forEach((value, key) => {
      urlParams[key] = value;
    });
  }
  return { preParamUrl, urlParams };
}

// Returns a set of substitutions for path pattern variables. e.g.
// matchUrlPartsToPathParts(['view', 'a', 'member', 'b'], ['view', ':viewId',
// 'member', ':memberId']) ==> {'viewId': 'a', 'memberId': 'b'} and
// matchUrlPartsToPathParts(['view', 'a', 'member', 'b'], ['func']) ==> null
export function matchUrlPartsToPathParts(
  urlParts: string[],
  pathParts: string[]
): { [key: string]: string } | null {
  if (pathParts.length !== urlParts.length) {
    return null;
  }

  const params: { [key: string]: string } = {};
  for (let i = 0; i < pathParts.length; i++) {
    if (pathParts[i].startsWith(':')) {
      const paramName = pathParts[i].substring(1);
      try {
        params[paramName] = decodeURIComponent(urlParts[i]);
      } catch (e) {
        params[paramName] = urlParts[i];
      }
    } else {
      let decodedUrlPart = urlParts[i];
      try {
        decodedUrlPart = decodeURIComponent(urlParts[i]);
      } catch (e) {
        decodedUrlPart = urlParts[i];
      }
      if (pathParts[i] !== urlParts[i] && pathParts[i] !== decodedUrlPart) {
        return null;
      }
    }
  }
  return params;
}

// ── Base href ────────────────────────────────────────────────────────────────
//
// The app may be served from a subpath (a GitHub Pages project site lives at
// /kids-learning-games/), so the browser's pathname is not the same thing as
// the route the app matches on. These helpers translate between the two: routes
// are always base-free inside the app, and the base is only added back when we
// touch the History API or emit an href.

/** Normalizes a base path so it always starts and ends with a slash. */
export function normalizeBasePath(path: string): string {
  const withStart = path.startsWith('/') ? path : `/${path}`;
  return withStart.endsWith('/') ? withStart : `${withStart}/`;
}

/** The path the document is served under, from `<base href>`. */
export function documentBasePath(): string {
  return normalizeBasePath(new URL(document.baseURI).pathname);
}

/**
 * Removes the base path and any leading slash, so the result is a route the
 * pathPatterns can match: `/kids-learning-games/play/maths` -> `play/maths`.
 * A path that does not carry the base is left alone (bar its leading slash),
 * which makes this safe to apply to already-stripped paths.
 */
export function stripBasePath(pathAndParams: string, basePath: string): string {
  let stripped: string;
  if (pathAndParams.startsWith(basePath)) {
    stripped = pathAndParams.substring(basePath.length);
  } else if (pathAndParams === basePath.slice(0, -1)) {
    // The base itself, written without its trailing slash.
    stripped = '';
  } else {
    stripped = pathAndParams.startsWith('/') ? pathAndParams.substring(1) : pathAndParams;
  }
  // Opening `/index.html` directly (e.g. a saved shortcut) lands on the map.
  if (stripped === 'index.html') return '';
  if (stripped.startsWith('index.html?')) return stripped.substring('index.html'.length);
  return stripped;
}

/** The inverse of stripBasePath: an absolute URL path the browser can use. */
export function withBasePath(pathAndParams: string, basePath: string): string {
  return `${basePath}${stripBasePath(pathAndParams, basePath)}`;
}

/**
 * Adds one query parameter to an href.
 *
 * `hrefForView` already carries the pattern's current url params across, so its
 * result may well have a query string on it. Appending `?name=value` by hand
 * then produces `path?level=2?challenge=x`, where everything after the second
 * `?` is silently swallowed as part of the first value — a bug that looks like
 * the app ignoring the link rather than like a malformed URL.
 */
export function withParam(href: string, name: string, value: string): string {
  const separator = href.includes('?') ? '&' : '?';
  return `${href}${separator}${encodeURIComponent(name)}=${encodeURIComponent(value)}`;
}

export function mergeSubsts(
  mergedSubsts: { [key: string]: string },
  substs: { [key: string]: string }
): { [key: string]: string } {
  for (const key in substs) {
    mergedSubsts[key] = substs[key];
  }
  return mergedSubsts;
}

// Given a URL and a set of pathPatterns, return the first matching
// pattern's substitutions (variables in URLs and params from the URL)
export function matchUrl(
  url: string,
  validPathPatterns: PathPatterns
): {
  patternId: string;
  pathParams: { [key: string]: string };
  urlParams: { [key: string]: string };
} | null {
  const { preParamUrl, urlParams } = parseUrlParams(url);
  const urlParts = preParamUrl.split('/');
  for (const [patternId, pathPattern] of Object.entries(validPathPatterns)) {
    const pathParams = matchUrlPartsToPathParts(
      urlParts,
      pathPattern.pathParts
    );
    if (pathParams) {
      return { patternId, pathParams, urlParams };
    }
  }
  return null;
}
