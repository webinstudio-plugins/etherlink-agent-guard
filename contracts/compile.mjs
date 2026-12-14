import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CONTRACTS_DIR = __dirname;
const ARTIFACTS_DIR = path.join(ROOT_DIR, 'artifacts');

function walkSolidityFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSolidityFiles(fullPath, baseDir));
    } else if (entry.isFile() && entry.name.endsWith('.sol')) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      results.push(rel);
    }
  }
  return results.sort();
}

export function compileContracts(writeArtifacts = true) {
  const solFiles = walkSolidityFiles(CONTRACTS_DIR);
  if (solFiles.length === 0) {
    throw new Error(`No Solidity files found in ${CONTRACTS_DIR}`);
  }

  const sources = {};
  for (const relPath of solFiles) {
    const absPath = path.join(CONTRACTS_DIR, relPath);
    sources[relPath] = { content: fs.readFileSync(absPath, 'utf8') };
  }

  const evmVersion = 'shanghai';
  const optimizer = { enabled: true, runs: 200 };

  const standardInput = {
    language: 'Solidity',
    sources,
    settings: {
      evmVersion,
      optimizer,
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'metadata'],
        },
      },
    },
  };

  const rawOutput = solc.compile(JSON.stringify(standardInput));
  const parsed = JSON.parse(rawOutput);

  const diagnostics = parsed.errors ?? [];
  const errors = diagnostics.filter((d) => d.severity === 'error');
  const warnings = diagnostics.filter((d) => d.severity !== 'error');

  if (errors.length > 0) {
    const formatted = errors.map((e) => e.formattedMessage).join('\n');
    throw new Error(`Solidity compilation failed with ${errors.length} error(s):\n${formatted}`);
  }

  if (warnings.length > 0) {
    const formatted = warnings.map((w) => w.formattedMessage).join('\n');
    throw new Error(
      `Solidity compilation produced ${warnings.length} warning(s) (strict 0-warning policy):\n${formatted}`
    );
  }

  if (writeArtifacts) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  const compilerVersion = solc.version();
  const summaryContracts = {};
  const compiledContracts = parsed.contracts ?? {};

  for (const [sourceName, contractMap] of Object.entries(compiledContracts)) {
    for (const [contractName, output] of Object.entries(contractMap)) {
      const creationHex = output.evm?.bytecode?.object ?? '';
      const deployedHex = output.evm?.deployedBytecode?.object ?? '';
      if (creationHex.length === 0) {
        continue;
      }

      const bytecode = `0x${creationHex}`;
      const deployedBytecode = `0x${deployedHex}`;
      const bytecodeSizeBytes = creationHex.length / 2;
      const deployedBytecodeSizeBytes = deployedHex.length / 2;
      const bytecodeSha256 = crypto
        .createHash('sha256')
        .update(Buffer.from(deployedHex, 'hex'))
        .digest('hex');

      if (deployedBytecodeSizeBytes > 24576) {
        throw new Error(
          `Contract ${contractName} exceeds EIP-170 24,576-byte limit (${deployedBytecodeSizeBytes} bytes)`
        );
      }

      const artifact = {
        contractName,
        sourceName,
        compilerVersion,
        evmVersion,
        optimizer,
        abi: output.abi,
        bytecode,
        deployedBytecode,
        bytecodeSizeBytes,
        deployedBytecodeSizeBytes,
        bytecodeSha256,
      };

      if (writeArtifacts) {
        fs.writeFileSync(
          path.join(ARTIFACTS_DIR, `${contractName}.json`),
          JSON.stringify(artifact, null, 2),
          'utf8'
        );
      }

      summaryContracts[contractName] = {
        sourceName,
        bytecodeSizeBytes,
        deployedBytecodeSizeBytes,
        eip170Percent: Number(((deployedBytecodeSizeBytes / 24576) * 100).toFixed(1)),
        abiEntryCount: output.abi.length,
        bytecodeSha256,
      };
    }
  }

  const summary = {
    compilerVersion,
    evmVersion,
    optimizer,
    warningsCount: warnings.length,
    errorsCount: errors.length,
    contracts: summaryContracts,
  };

  if (writeArtifacts) {
    fs.writeFileSync(
      path.join(ARTIFACTS_DIR, 'manifest.json'),
      JSON.stringify(summary, null, 2),
      'utf8'
    );
  }

  return summary;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const summary = compileContracts(true);
  console.log(`Compiled with solc ${summary.compilerVersion} (evmVersion=${summary.evmVersion})`);
  console.log(`Errors: ${summary.errorsCount} | Warnings: ${summary.warningsCount}`);
  for (const [name, info] of Object.entries(summary.contracts)) {
    console.log(
      `  - ${name} (${info.sourceName}): init=${info.bytecodeSizeBytes}B, runtime=${info.deployedBytecodeSizeBytes}B (${info.eip170Percent}% of EIP-170), abiEntries=${info.abiEntryCount}`
    );
  }
}
