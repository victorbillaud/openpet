import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { builtinModules } from "node:module"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import ts from "typescript"
import { layerOf, layers } from "./layers.mjs"

const scope = "@openpet/"
const sourceFile = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/

/** @typedef {{ name: string, dir: string, layer: string | undefined, sources: string }} Unit */

/** @param {string} root */
function findUnits(root) {
  /** @type {Unit[]} */
  const units = []
  const packages = join(root, "packages")
  if (existsSync(packages)) {
    for (const name of readdirSync(packages)) {
      const dir = join(packages, name)
      if (!existsSync(join(dir, "package.json"))) continue
      units.push({ name, dir, layer: layerOf(name), sources: join(dir, "src") })
    }
  }
  const examples = join(root, "examples")
  if (existsSync(examples)) {
    units.push({
      name: "examples",
      dir: examples,
      layer: layerOf("examples"),
      sources: examples,
    })
  }
  return units
}

/** @param {string} dir @returns {string[]} */
function listSources(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (entry === "node_modules") return []
    if (statSync(path).isDirectory()) return listSources(path)
    return sourceFile.test(entry) ? [path] : []
  })
}

/**
 * @param {string} file
 * @returns {{ specifier: string, typeOnly: boolean }[]}
 */
function readImports(file) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true
  )
  /** @type {{ specifier: string, typeOnly: boolean }[]} */
  const found = []

  /** @param {ts.Node} node */
  function visit(node) {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.importClause
      const named = clause?.namedBindings
      const typeOnly =
        !!clause &&
        (clause.isTypeOnly ||
          (!clause.name &&
            !!named &&
            ts.isNamedImports(named) &&
            named.elements.length > 0 &&
            named.elements.every((element) => element.isTypeOnly)))
      found.push({ specifier: node.moduleSpecifier.text, typeOnly })
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.exportClause
      const typeOnly =
        node.isTypeOnly ||
        (!!clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((element) => element.isTypeOnly))
      found.push({ specifier: node.moduleSpecifier.text, typeOnly })
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      found.push({
        specifier: node.moduleReference.expression.text,
        typeOnly: node.isTypeOnly,
      })
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === "require"))
    ) {
      const [argument] = node.arguments
      if (argument && ts.isStringLiteralLike(argument)) {
        found.push({ specifier: argument.text, typeOnly: false })
      }
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      found.push({ specifier: node.argument.literal.text, typeOnly: true })
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
  return found
}

/** @param {string} specifier */
function isBuiltin(specifier) {
  return (
    specifier.startsWith("node:") ||
    builtinModules.includes(specifier.split("/")[0] ?? "")
  )
}

/** @param {string} layer */
function allowedText(layer) {
  const rule = layers[layer]
  if (!rule) return "nothing"
  const types = (rule.typeImports ?? []).map((name) => `types from ${name}`)
  const all = [...rule.imports, ...types]
  return all.length ? all.join(", ") : "nothing"
}

/**
 * Checks every source import and runtime dependency against scripts/layers.mjs.
 * @param {string} root
 * @returns {string[]} One message per violation.
 */
function checkDeps(root) {
  const units = findUnits(root)
  /** @type {string[]} */
  const problems = []

  for (const unit of units) {
    const where = relative(root, unit.dir)
    const layer = unit.layer
    if (!layer) {
      problems.push(`${where}: no layer. Add it to scripts/layers.mjs.`)
      continue
    }
    const rule = /** @type {import("./layers.mjs").Layer} */ (layers[layer])

    /**
     * @param {string} name
     * @param {string} target The layer of `name`.
     * @param {boolean} typeOnly
     */
    function allows(name, target, typeOnly) {
      return (
        name === unit.name ||
        rule.imports.includes(target) ||
        (typeOnly && (rule.typeImports ?? []).includes(target))
      )
    }

    const manifest = join(unit.dir, "package.json")
    if (existsSync(manifest)) {
      const pkg = JSON.parse(readFileSync(manifest, "utf8"))
      for (const field of [
        "dependencies",
        "peerDependencies",
        "optionalDependencies",
      ]) {
        for (const name of Object.keys(pkg[field] ?? {})) {
          if (!name.startsWith(scope)) {
            problems.push(
              `${where}/package.json: ${field} has ${name}. Shipped packages have zero runtime dependencies.`
            )
            continue
          }
          const unscoped = name.slice(scope.length)
          const target = layerOf(unscoped)
          const typeLayer = (rule.typeImports ?? []).includes(target ?? "")
          if (!target || !(allows(unscoped, target, false) || typeLayer)) {
            problems.push(
              `${where}/package.json: ${layer} may not depend on ${name}. It may import ${allowedText(layer)}.`
            )
          }
        }
      }
    }

    for (const file of listSources(unit.sources)) {
      const at = relative(root, file)
      for (const { specifier, typeOnly } of readImports(file)) {
        if (specifier.startsWith(".")) {
          const target = resolve(dirname(file), specifier)
          if (target !== unit.dir && !target.startsWith(unit.dir + sep)) {
            problems.push(
              `${at}: imports ${specifier} from outside ${where}. Import another package by its name.`
            )
          }
          continue
        }
        if (specifier.startsWith(scope)) {
          const name = specifier.slice(scope.length).split("/")[0] ?? ""
          const target = layerOf(name)
          if (!target) {
            problems.push(`${at}: imports ${specifier}, which has no layer.`)
          } else if (!allows(name, target, typeOnly)) {
            const typesOnly =
              !typeOnly && (rule.typeImports ?? []).includes(target)
            problems.push(
              typesOnly
                ? `${at}: ${layer} may import only types from ${specifier}. Use \`import type\`.`
                : `${at}: ${layer} may not import ${specifier} (${target}). It may import ${allowedText(layer)}.`
            )
          }
          continue
        }
        if (isBuiltin(specifier)) {
          if (!rule.platform) {
            problems.push(
              `${at}: ${layer} may not import ${specifier}. Only host adapters use the platform.`
            )
          }
          continue
        }
        problems.push(
          `${at}: imports ${specifier}. Shipped packages have zero runtime dependencies.`
        )
      }
    }
  }
  return problems
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..")
  )
  const problems = checkDeps(root)
  for (const problem of problems) console.error(problem)
  if (problems.length) {
    console.error(`\n${problems.length} dependency rule violation(s).`)
    process.exit(1)
  }
  console.log("Dependency rules hold.")
}

export { checkDeps }
