(async function init() {
  if (!Api.token()) { location.href = 'login.html'; return; }

  let currentUser = JSON.parse(localStorage.getItem('crm_user') || '{}');
  let currentOrg = {};

  document.getElementById('userTag').textContent = `${currentUser.name || ''} · ${currentUser.role || ''}`;

  document.getElementById('logoutBtn').addEventListener('click', () => {
    Api.clearSession();
    location.href = 'login.html';
  });

  // ---- View switching ----
  const views = ['overview', 'team', 'audit', 'settings'];
  document.querySelectorAll('.sidebar-crm .nav-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = link.dataset.view;
      views.forEach((v) => {
        document.getElementById(`view-${v}`).style.display = v === target ? 'block' : 'none';
      });
      document.querySelectorAll('.sidebar-crm .nav-link').forEach((l) => l.classList.remove('active'));
      link.classList.add('active');
      if (target === 'team') loadTeam();
      if (target === 'audit') loadAudit();
      if (target === 'settings') loadSettings();
    });
  });

  // ---- Overview ----
  async function loadOverview() {
    try {
      const { org, usage } = await Api.get('/api/org');
      currentOrg = org;
      document.getElementById('orgSlugTag').textContent = `/ ${org.slug}`;
      document.getElementById('statPlan').textContent = org.plan[0].toUpperCase() + org.plan.slice(1);
      document.getElementById('planBadge').textContent = usage.seatLimit ? `${usage.seatLimit} seat limit` : 'unlimited seats';
      document.getElementById('statSeats').textContent = `${usage.seatCount}${usage.seatLimit ? ' / ' + usage.seatLimit : ''}`;
      document.getElementById('statRole').textContent = currentUser.role;

      const { users } = await Api.get('/api/users/activity');
      document.getElementById('activityBody').innerHTML = users.slice(0, 8).map((u) => `
        <tr><td>${escapeHtml(u.name)} <span class="badge-role badge-${u.role}">${u.role}</span></td>
        <td class="text-muted-crm">${timeAgo(u.lastActiveAt)}</td></tr>
      `).join('') || '<tr><td colspan="2" class="text-muted-crm">No activity yet.</td></tr>';

      if (currentUser.role === 'member') {
        document.getElementById('auditNavLink').style.display = 'none';
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ---- Team ----
  async function loadTeam() {
    try {
      const { users } = await Api.get('/api/users');
      const canManage = currentUser.role !== 'member';
      document.getElementById('teamBody').innerHTML = users.map((u) => `
        <tr>
          <td>${escapeHtml(u.name)}</td>
          <td class="text-muted-crm">${escapeHtml(u.email)}</td>
          <td>
            ${currentUser.role === 'owner' && u.role !== 'owner' ? `
              <select class="form-select form-select-crm form-select-sm role-select" data-id="${u.id}" style="width:auto; display:inline-block;">
                <option value="member" ${u.role === 'member' ? 'selected' : ''}>Member</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
              </select>
            ` : `<span class="badge-role badge-${u.role}">${u.role}</span>`}
          </td>
          <td>${u.verified ? '<span class="text-cyan">✓ verified</span>' : '<span class="text-muted-crm">pending</span>'}</td>
          <td class="text-muted-crm">${timeAgo(u.lastActiveAt)}</td>
          <td>
            ${canManage && u.role !== 'owner' && u.id !== currentUser.id
              ? `<button class="btn btn-ghost btn-sm remove-user" data-id="${u.id}">Remove</button>` : ''}
          </td>
        </tr>
      `).join('');

      document.querySelectorAll('.role-select').forEach((sel) => {
        sel.addEventListener('change', async () => {
          try {
            await Api.patch(`/api/users/${sel.dataset.id}/role`, { role: sel.value });
            toast('Role updated.');
            loadTeam();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
      document.querySelectorAll('.remove-user').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Remove this person from the workspace?')) return;
          try {
            await Api.del(`/api/users/${btn.dataset.id}`);
            toast('User removed.');
            loadTeam();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  document.getElementById('inviteBtn').addEventListener('click', () => {
    const form = document.getElementById('inviteForm');
    form.style.display = form.style.display === 'none' ? 'block' : 'none';
  });

  document.getElementById('sendInviteBtn').addEventListener('click', async () => {
    const name = document.getElementById('inviteName').value;
    const email = document.getElementById('inviteEmail').value;
    const role = document.getElementById('inviteRole').value;
    const resultEl = document.getElementById('inviteResult');
    resultEl.innerHTML = '';
    try {
      const data = await Api.post('/api/users/invite', { name, email, role });
      resultEl.innerHTML = `
        <div class="text-cyan">✓ ${escapeHtml(data.message)}</div>
        <div class="text-muted-crm mt-1">No mail server in this demo — temp password: <span class="text-gold">${escapeHtml(data.devInvite.tempPassword)}</span></div>
        <div class="text-muted-crm">Verify link: <a href="${data.devInvite.verifyLink}" class="text-gold">${data.devInvite.verifyLink}</a></div>`;
      loadTeam();
      loadOverview();
    } catch (err) {
      resultEl.innerHTML = `<div class="text-danger">✕ ${escapeHtml(err.message)}</div>`;
    }
  });

  // ---- Audit ----
  async function loadAudit() {
    try {
      const { entries } = await Api.get('/api/audit');
      document.getElementById('auditBody').innerHTML = entries.map((e) => `
        <tr>
          <td class="text-muted-crm">${new Date(e.createdAt).toLocaleString()}</td>
          <td>${escapeHtml(e.actorName || 'system')}</td>
          <td class="text-cyan">${escapeHtml(e.action)}</td>
          <td class="text-muted-crm">${escapeHtml(e.details || '')}</td>
        </tr>
      `).join('') || '<tr><td colspan="4" class="text-muted-crm">No audit entries yet.</td></tr>';
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ---- Settings ----
  async function loadSettings() {
    try {
      const { org, plans } = await Api.get('/api/org');
      document.getElementById('orgNameInput').value = org.name;
      const isOwner = currentUser.role === 'owner';
      document.getElementById('orgNameInput').disabled = !isOwner;
      document.getElementById('saveOrgNameBtn').disabled = !isOwner;

      document.getElementById('planCards').innerHTML = Object.entries(plans).map(([key, p]) => `
        <div class="col-md-4">
          <div class="card-crm p-3 ${org.plan === key ? 'border-warning' : ''}" style="${org.plan === key ? 'border-color: var(--gold) !important;' : ''}">
            <p class="text-gold mb-1">${p.label}</p>
            <p class="mono-sm text-muted-crm mb-2">${p.maxUsers === null || p.maxUsers === Infinity ? 'Unlimited seats' : p.maxUsers + ' seats'} · $${p.price}/mo</p>
            ${org.plan === key
              ? '<span class="badge-role badge-plan">current plan</span>'
              : (isOwner ? `<button class="btn btn-outline-cyan btn-sm w-100 plan-btn" data-plan="${key}">Switch to ${p.label}</button>` : '')}
          </div>
        </div>
      `).join('');

      document.querySelectorAll('.plan-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await Api.patch('/api/org/plan', { plan: btn.dataset.plan });
            toast('Plan updated.');
            loadSettings();
            loadOverview();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  document.getElementById('saveOrgNameBtn').addEventListener('click', async () => {
    try {
      await Api.patch('/api/org', { name: document.getElementById('orgNameInput').value });
      toast('Organization renamed.');
      loadOverview();
    } catch (err) { toast(err.message, 'error'); }
  });

  loadOverview();
})();
