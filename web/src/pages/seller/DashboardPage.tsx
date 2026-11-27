import { Link } from 'react-router';

import { formatMoney } from '../../lib/format';
import { useSellerDashboard } from '../../lib/queries';
import { ErrorState, Header, Loading } from '../../ui/kit';

export function DashboardPage() {
  const dashboard = useSellerDashboard();
  return (
    <main className="screen">
      <Header large title="Dashboard" subtitle={dashboard.data?.storeName} />
      <div className="content stack-lg">
        {dashboard.isPending ? (
          <Loading />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
        ) : (
          <>
            <div className="stats">
              {[
                { label: 'Revenue', value: formatMoney(dashboard.data.revenue) },
                { label: 'Open orders', value: dashboard.data.openOrders },
                { label: 'Live products', value: dashboard.data.products.active },
                { label: 'Drafts', value: dashboard.data.products.draft },
                { label: 'Units in stock', value: dashboard.data.unitsInStock },
                { label: 'Archived', value: dashboard.data.products.archived },
              ].map(stat => (
                <div key={stat.label} className="stat frosted">
                  <span className="label">{stat.label}</span>
                  <strong>{stat.value}</strong>
                </div>
              ))}
            </div>
            <div className="row-actions">
              <Link className="button primary" to="/seller/products/new">Add a product</Link>
              <Link className="button" to="/seller/orders">View orders</Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
