import type { ReactNode } from 'react';
import type { CidrCalculationResult } from './cidr-math';
import type { CidrSubnetCalculatorState } from './cidr-subnet-calculator-simulation';

function DataRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words font-mono text-text">{children}</dd>
    </>
  );
}

function BitBoundarySvg({ calc }: { calc: CidrCalculationResult }) {
  const totalWidth = 640;
  const barX = 16;
  const barWidth = 608; // 608 / 32 = 19px per bit!
  const bitWidth = barWidth / 32;
  const netWidth = calc.prefixLength * bitWidth;
  const hostWidth = (32 - calc.prefixLength) * bitWidth;
  const splitX = barX + netWidth;

  const bitsFlat = calc.ipBinary.replace(/\./g, '');

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 126`}
      role="img"
      aria-label={`32-bit IPv4 boundary split at /${calc.prefixLength}: ${calc.prefixLength} network bits and ${calc.hostBits} host bits`}
      className="w-full h-auto rounded-md border border-border bg-surface p-2 text-text"
    >
      <title>{`32-bit CIDR boundary for ${calc.normalizedCidr}`}</title>
      <desc>{`Visual split of ${calc.inputIp} (${calc.ipBinary}) into ${calc.prefixLength} fixed network prefix bits and ${calc.hostBits} host identifier bits, with octet dividers at bits 8, 16, and 24.`}</desc>

      {/* Top region labels */}
      <text x={barX} y={18} className="fill-current text-[11px] font-semibold">
        {`Network Prefix: ${calc.prefixLength} bit${calc.prefixLength === 1 ? '' : 's'} (fixed)`}
      </text>
      <text x={barX + barWidth} y={18} textAnchor="end" className="fill-current text-[11px] opacity-75">
        {`Host Identifier: ${calc.hostBits} bit${calc.hostBits === 1 ? '' : 's'} (2^${calc.hostBits} = ${calc.totalAddresses.toLocaleString('en-US')})`}
      </text>

      {/* Network bit region */}
      {netWidth > 0 && (
        <rect
          x={barX}
          y={28}
          width={netWidth}
          height={42}
          rx={3}
          className="fill-accent/15 stroke-accent"
          strokeWidth={1.25}
        />
      )}

      {/* Host bit region */}
      {hostWidth > 0 && (
        <rect
          x={splitX}
          y={28}
          width={hostWidth}
          height={42}
          rx={3}
          className="fill-current/5 stroke-border"
          strokeWidth={1}
        />
      )}

      {/* Individual 32 bits */}
      {Array.from({ length: 32 }).map((_, idx) => {
        const x = barX + idx * bitWidth;
        const isNet = idx < calc.prefixLength;
        return (
          <g key={idx}>
            {idx > 0 && (
              <line
                x1={x}
                y1={28}
                x2={x}
                y2={70}
                className="stroke-border"
                strokeWidth={idx % 8 === 0 ? 1.5 : 0.4}
                strokeDasharray={idx % 8 === 0 ? undefined : '2 2'}
              />
            )}
            <text
              x={x + bitWidth / 2}
              y={54}
              textAnchor="middle"
              className={`font-mono text-[11px] ${isNet ? 'fill-accent font-semibold' : 'fill-current opacity-85'}`}
            >
              {bitsFlat[idx]}
            </text>
          </g>
        );
      })}

      {/* Prefix split marker */}
      <line
        x1={splitX}
        y1={22}
        x2={splitX}
        y2={80}
        className="stroke-accent"
        strokeWidth={2.25}
      />
      <text
        x={Math.min(barX + barWidth - 18, Math.max(barX + 18, splitX))}
        y={94}
        textAnchor="middle"
        className="fill-accent font-mono text-[11px] font-semibold"
      >
        {`/${calc.prefixLength} boundary`}
      </text>

      {/* Octet captions */}
      {[0, 1, 2, 3].map((octetIdx) => {
        const center = barX + (octetIdx * 8 + 4) * bitWidth;
        const octetDecimal = calc.inputIp.split('.')[octetIdx];
        return (
          <text
            key={octetIdx}
            x={center}
            y={114}
            textAnchor="middle"
            className="fill-current font-mono text-[10px] opacity-65"
          >
            {`Octet ${octetIdx + 1}: ${octetDecimal} (bits ${octetIdx * 8 + 1}–${(octetIdx + 1) * 8})`}
          </text>
        );
      })}
    </svg>
  );
}

export function renderCidrSubnetCalculatorState(state: CidrSubnetCalculatorState): ReactNode {
  if (state.inputError) {
    return (
      <div role="alert" className="rounded-md border border-error/60 bg-error/5 px-3 py-2.5 text-[13px] text-text">
        <p className="font-medium text-error">Invalid CIDR Configuration</p>
        <p className="mt-1 text-text-secondary">{state.inputError}</p>
      </div>
    );
  }

  if (state.stage === 0 || !state.calculation) {
    return (
      <div className="space-y-2 text-[13px]">
        <p className="font-medium text-text">
          Ready to evaluate <span className="font-mono">{state.ipInput}/{state.prefixLength}</span> ({state.mode} mode)
        </p>
        <p className="text-text-secondary">
          Step forward on the timeline to apply the 32-bit binary mask, compute network/broadcast and cloud reservations,
          audit capacity for <span className="font-mono">{state.requiredHosts.toLocaleString('en-US')}</span> hosts, and test forwarding toward{' '}
          <span className="font-mono">{state.destinationIpInput}</span>.
        </p>
      </div>
    );
  }

  const calc = state.calculation;

  return (
    <div className="space-y-4 text-[13px]">
      {/* Accessible SVG 32-bit boundary diagram */}
      <BitBoundarySvg calc={calc} />

      {/* Step 1: Masking & Network Prefix */}
      <section aria-label="Binary subnet mask and network prefix" className="rounded-md border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            1. Binary Mask &amp; Network Prefix
          </h4>
          <span className="rounded border border-border bg-bg-subtle px-2 py-0.5 font-mono text-[12px] text-text">
            {calc.normalizedCidr}
          </span>
        </div>

        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <DataRow label="Input IPv4">{calc.inputIp} ({calc.ipBinary})</DataRow>
          <DataRow label={`Mask (/${calc.prefixLength})`}>{calc.subnetMask} ({calc.maskBinary})</DataRow>
          <DataRow label="Wildcard mask">{calc.wildcardMask}</DataRow>
          <DataRow label="Network (IP & Mask)">{calc.networkAddress} ({calc.networkBinary})</DataRow>
        </dl>

        {state.hostBitsNonZero && (
          <p className="mt-2 rounded border border-border bg-bg-subtle px-2.5 py-1.5 text-[12px] text-text-secondary">
            Note: <span className="font-mono text-text">{calc.inputIp}</span> has non-zero host bits, so it identifies an
            interface inside block <span className="font-mono text-text">{calc.normalizedCidr}</span>.
          </p>
        )}
      </section>

      {/* Step 2: Broadcast, Usable Range & Cloud Reservations */}
      {state.stage >= 2 && (
        <section aria-label="Subnet boundaries and usable host addresses" className="rounded-md border border-border bg-surface p-3 space-y-2.5">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            2. Address Boundaries &amp; Usable Host Pool ({calc.mode})
          </h4>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <DataRow label="Address span">{calc.networkAddress} – {calc.lastAddress}</DataRow>
            <DataRow label="Directed broadcast">
              {calc.broadcastAddress === null
                ? 'None (no broadcast address for this prefix)'
                : calc.hasDirectedBroadcast
                  ? calc.broadcastAddress
                  : `${calc.broadcastAddress} (slot reserved; cloud fabric blocks L2 broadcast)`}
            </DataRow>
            <DataRow label="Total addresses">{calc.totalAddresses.toLocaleString('en-US')}</DataRow>
            <DataRow label="Usable host count">{calc.usableHostCount.toLocaleString('en-US')}</DataRow>
            <DataRow label="Usable host range">
              {calc.firstUsableHost && calc.lastUsableHost
                ? `${calc.firstUsableHost} – ${calc.lastUsableHost}`
                : 'None (0 usable host IPs)'}
            </DataRow>
          </dl>

          {calc.rfcNote && (
            <p className="rounded border border-border bg-bg-subtle px-2.5 py-1.5 text-[12px] text-text-secondary">
              {calc.rfcNote}
            </p>
          )}

          {calc.cloudReservedIps.length > 0 && (
            <div>
              <p className="text-[12px] font-medium text-text">
                5 Cloud-Reserved Subnet Addresses ({calc.mode === 'aws-vpc' ? 'AWS VPC' : 'Azure VNet'}):
              </p>
              <ul className="mt-1 grid gap-1 font-mono text-[11.5px] text-text-secondary sm:grid-cols-2">
                {calc.cloudReservedIps.map((item) => (
                  <li key={item.offset} className="rounded border border-border-subtle bg-bg-subtle/60 px-2 py-1">
                    <span className="font-semibold text-text">{item.address}</span> ({item.offset}): {item.purpose}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Step 3: Capacity Audit */}
      {state.stage >= 3 && state.capacityAudit && (
        <section
          aria-label="Host capacity audit"
          className={`rounded-md border p-3 ${
            state.capacityAudit.meetsRequirement
              ? 'border-success/50 bg-surface'
              : 'border-error/60 bg-error/5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              3. Workload Capacity Audit
            </h4>
            <span
              className={`font-mono text-[12px] font-semibold ${
                state.capacityAudit.meetsRequirement ? 'text-success' : 'text-error'
              }`}
            >
              {state.capacityAudit.meetsRequirement ? 'PASSES CAPACITY' : 'INSUFFICIENT USABLE IPS'}
            </span>
          </div>
          <p className="mt-1.5 text-text">{state.capacityAudit.summary}</p>
        </section>
      )}

      {/* Step 4: Bitwise Local-vs-Default-Gateway Check */}
      {state.stage >= 4 && state.forwardingCheck && (
        <section
          aria-label="Bitwise local versus default gateway forwarding check"
          className={`rounded-md border p-3 space-y-2 ${
            state.forwardingCheck.validDestination
              ? 'border-border bg-surface'
              : 'border-error/60 bg-error/5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              4. Local Subnet vs. Default Gateway Forwarding Check
            </h4>
            <span className="rounded border border-border bg-bg-subtle px-2 py-0.5 font-mono text-[11.5px] text-text">
              {state.forwardingCheck.outcome === 'limited-broadcast-lan' && 'LIMITED BROADCAST (Local Link Only)'}
              {state.forwardingCheck.outcome === 'direct-layer2-lan' && 'ON-LINK (Direct L2 / ARP)'}
              {state.forwardingCheck.outcome === 'default-gateway-routed' && 'OFF-SUBNET (Send to Default Gateway)'}
              {state.forwardingCheck.outcome === 'loopback-kernel' && 'KERNEL LOOPBACK (lo)'}
              {state.forwardingCheck.outcome === 'same-host-local' && 'LOCAL INTERFACE (Self)'}
              {state.forwardingCheck.outcome === 'invalid-destination' && 'INVALID DESTINATION'}
            </span>
          </div>

          {state.forwardingCheck.error ? (
            <p role="alert" className="text-error">
              {state.forwardingCheck.error}
            </p>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <DataRow label="Source & Mask">{calc.inputIp} &amp; {calc.subnetMask} = {calc.networkAddress}</DataRow>
              <DataRow label="Dest & Mask">
                {state.forwardingCheck.destinationCanonical} &amp; {calc.subnetMask} = {state.forwardingCheck.destinationMaskedNetwork}
              </DataRow>
              {state.forwardingCheck.defaultGatewayIp && (
                <DataRow label="Default gateway">{state.forwardingCheck.defaultGatewayIp}</DataRow>
              )}
            </dl>
          )}

          <p className="text-text-secondary">{state.forwardingCheck.explanation}</p>
        </section>
      )}
    </div>
  );
}
