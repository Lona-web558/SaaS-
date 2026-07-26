const PLANS = {
  free: { label: 'Free', maxUsers: 3, price: 0 },
  pro: { label: 'Pro', maxUsers: 20, price: 49 },
  enterprise: { label: 'Enterprise', maxUsers: Infinity, price: 199 }
};

function planOrDefault(plan) {
  return PLANS[plan] ? plan : 'free';
}

module.exports = { PLANS, planOrDefault };
