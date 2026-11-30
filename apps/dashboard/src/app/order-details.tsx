import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { formatEgp, formatOrderCode, formatTime, statusLabel } from '../lib/order-types';
import type { DashboardOrder, OrderStatus } from '../lib/order-types';

const prepOptions = [5, 10, 15, 20, 25, 30, 40, 45, 60, 90, 120];
const quickRejectionReasons = [
  'One or more items are out of stock.',
  'Kitchen is currently at capacity.',
  'Kitchen is closing soon.',
];
const nextSteps: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  accepted: { status: 'preparing', label: 'Mark as Preparing' },
  preparing: { status: 'ready', label: 'Mark as Ready for Pickup' },
  ready: { status: 'completed', label: 'Mark as Completed' },
};

export function Status({ order }: { order: DashboardOrder }) {
  return <span className={`status ${order.status}`}>{statusLabel(order.status, order.rejection_reason)}</span>;
}

type Props = { order: DashboardOrder; pending: boolean; onUpdate: (form: FormData) => void };

function OrderAction({ order, pending, status, onUpdate, children }: Props & { status: OrderStatus; children: ReactNode }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) onUpdate(new FormData(event.currentTarget));
  }

  return (
    <form className="order-action" onSubmit={submit}>
      <input type="hidden" name="order" value={order.id} />
      <input type="hidden" name="version" value={order.updated_at} />
      <input type="hidden" name="status" value={status} />
      <fieldset disabled={pending}>{children}</fieldset>
    </form>
  );
}

function Estimate({ minutes }: { minutes?: number | null }) {
  const choices = minutes && !prepOptions.includes(minutes) ? [...prepOptions, minutes].sort((a, b) => a - b) : prepOptions;
  return (
    <label>Estimated prep time
      <select name="eta" defaultValue={minutes ?? ''} required>
        <option value="" disabled>Choose minutes</option>
        {choices.map((value) => <option key={value} value={value}>{value} min</option>)}
      </select>
    </label>
  );
}

export function OrderDetails({ order, pending, onUpdate }: Props) {
  const [reason, setReason] = useState('');
  const [copied, setCopied] = useState(false);
  const inPrep = order.status === 'accepted' || order.status === 'preparing';
  const next = nextSteps[order.status];
  const actionProps = { order, pending, onUpdate };

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(order.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="details panel" aria-labelledby="details-title">
      <div className="details-heading">
        <div>
          <h2 id="details-title">Order {formatOrderCode(order.id)}</h2>
          <div className="reference-row">
            <p className="order-reference">{order.id}</p>
            <button type="button" className="copy-button" onClick={() => void copyReference()}>
              {copied ? 'Copied' : 'Copy ref'}
            </button>
          </div>
        </div>
        <Status order={order} />
      </div>
      <dl className="order-times">
        <div><dt>Placed</dt><dd>{formatTime(order.created_at)}</dd></div>
        <div><dt>Requested pickup</dt><dd>{formatTime(order.requested_pickup_at)}</dd></div>
        <div><dt>Estimated prep</dt><dd>{order.estimated_preparation_minutes ? `${order.estimated_preparation_minutes} min` : 'Awaiting estimate'}</dd></div>
      </dl>
      {order.rejection_reason && <div className="feedback error"><strong>Rejection reason</strong><p>{order.rejection_reason}</p></div>}

      <div className="table-scroll">
        <table className="items-table">
          <caption>Order items</caption>
          <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Each</th><th scope="col">Amount</th></tr></thead>
          <tbody>{order.order_items.map((line) => (
            <tr key={line.menu_item_id}><th scope="row">{line.item_name}</th><td>{line.quantity}</td><td>{formatEgp(line.unit_price_piastres)}</td><td>{formatEgp(line.line_total_piastres)}</td></tr>
          ))}</tbody>
          <tfoot><tr><th scope="row" colSpan={3}>Total</th><td>{formatEgp(order.total_piastres)}</td></tr></tfoot>
        </table>
      </div>

      {(order.status === 'pending' || next) && (
        <div className="workflow" aria-label="Order actions" aria-busy={pending}>
          {pending && <p role="status" className="muted">Saving order update…</p>}
          {order.status === 'pending' && (
            <>
              <OrderAction {...actionProps} status="accepted"><Estimate /><button className="button" type="submit">Accept Order</button></OrderAction>
              <details className="order-disclosure">
                <summary>Reject Order</summary>
                <div className="quick-reasons" aria-label="Common rejection reasons">
                  {quickRejectionReasons.map((preset) => (
                    <button key={preset} type="button" className="chip" disabled={pending} onClick={() => setReason(preset)}>
                      {preset}
                    </button>
                  ))}
                </div>
                <OrderAction {...actionProps} status="cancelled">
                  <label>Reason for rejection
                    <textarea
                      name="reason"
                      rows={3}
                      maxLength={250}
                      required
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <button className="button danger" type="submit">Confirm rejection</button>
                </OrderAction>
              </details>
            </>
          )}
          {next && <OrderAction {...actionProps} status={next.status}><button className="button" type="submit">{next.label}</button></OrderAction>}
          {inPrep && (
            <>
              <OrderAction {...actionProps} status={order.status}>
                <Estimate minutes={order.estimated_preparation_minutes} />
                <button className="button secondary" type="submit">Update prep time</button>
              </OrderAction>
              <details className="order-disclosure">
                <summary>Cancel order</summary>
                <OrderAction {...actionProps} status="cancelled"><button className="button danger" type="submit">Confirm cancellation</button></OrderAction>
              </details>
            </>
          )}
        </div>
      )}

      <section className="order-history" aria-labelledby="history-title">
        <h3 id="history-title">Status history</h3>
        {order.order_status_history.length === 0 ? <p className="muted">No status events recorded.</p> : (
          <ol>{order.order_status_history.map((event) => (
            <li key={event.id}>
              <span>{statusLabel(event.to_status, order.rejection_reason)}</span>
              <time dateTime={event.changed_at}>{formatTime(event.changed_at)}</time>
            </li>
          ))}</ol>
        )}
      </section>
    </section>
  );
}
