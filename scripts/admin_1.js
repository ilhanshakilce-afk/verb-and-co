    (function initAdminCenter() {
      var adminToken = sessionStorage.getItem('verb_admin_tok') || '';
      var activeStage = 'all';
      var searchQuery = '';
      var activePerms = [];

      function authHeaders() {
        var h = { 'Content-Type': 'application/json' };
        if (adminToken) h['Authorization'] = 'Bearer ' + adminToken;
        return h;
      }

      function hasPerm(p) {
        return !activePerms.length || activePerms.indexOf(p) !== -1;
      }

      // Populate POS Product Dropdown
      var posSel = document.getElementById('pos-product');
      var reg = (typeof VERB_PRODUCTS_REGISTRY !== 'undefined' && VERB_PRODUCTS_REGISTRY) || window.VERB_PRODUCTS_REGISTRY || {};
      Object.keys(reg).forEach(function (handle) {
        var p = reg[handle];
        var o = document.createElement('option');
        o.value = handle;
        o.textContent = p.title + ' — Tk ' + p.price_num;
        posSel.appendChild(o);
      });

      function switchAdminTab(tabName) {
        document.querySelectorAll('.ad-tab-btn').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-ad-tab') === tabName);
        });
        document.querySelectorAll('.ad-pane').forEach(function (p) {
          p.classList.toggle('active', p.id === 'ad-pane-' + tabName);
        });
        if (tabName === 'orders') loadOrders();
        else if (tabName === 'inventory') loadInventory();
        else if (tabName === 'coupons') loadCoupons();
        else if (tabName === 'tickets') loadTickets();
        else if (tabName === 'blocklist') loadBlocklist();
        else if (tabName === 'staff') loadStaff();
        else if (tabName === 'audit') loadAuditLogs();
      }

      document.querySelectorAll('.ad-tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          switchAdminTab(btn.getAttribute('data-ad-tab'));
        });
      });

      function loadAdminSessionProfile() {
        return fetch('/api/admin/me', { headers: authHeaders() })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (me) {
            if (!me || !me.ok) return null;
            activePerms = Array.isArray(me.permissions) ? me.permissions : [];
            var badge = document.getElementById('ad-role-badge');
            badge.style.display = 'inline-block';
            badge.textContent = (me.staffId || 'admin@verbandco') + ' · ' + (me.role || 'SUPER_ADMIN');
            document.getElementById('ad-open-pos-btn').style.display = hasPerm('pos:create') ? 'inline-flex' : 'none';
            document.getElementById('ad-export-csv-btn').style.display = hasPerm('orders:export') ? 'inline-flex' : 'none';
            document.getElementById('ad-tab-staff-btn').style.display = hasPerm('staff:write') ? 'inline-flex' : 'none';
            var blBtn = document.getElementById('ad-tab-blocklist-btn');
            if (blBtn) blBtn.style.display = hasPerm('orders:read') ? 'inline-flex' : 'none';
            document.getElementById('ad-logout-btn').style.display = 'inline-flex';
            return me;
          }).catch(function () { return null; });
      }

      function loadOrders() {
        var url = '/api/admin/orders?stage=' + encodeURIComponent(activeStage) + '&q=' + encodeURIComponent(searchQuery);
        fetch(url, { headers: authHeaders() })
          .then(function (r) {
            if (r.status === 401) throw new Error('unauth');
            return r.json();
          })
          .then(function (data) {
            if (!data || !data.ok) throw new Error('err');
            document.getElementById('ad-login-gate').style.display = 'none';
            document.getElementById('ad-main-panel').style.display = 'block';
            loadAdminSessionProfile();

            var st = data.stats || {};
            document.getElementById('kpi-total-orders').textContent = String(st.totalOrders || 0);
            document.getElementById('kpi-revenue').textContent = 'Tk ' + Number(st.totalRevenue || 0).toLocaleString('en-US');
            document.getElementById('kpi-pending').textContent = String(st.pendingDispatch || 0);
            document.getElementById('kpi-dispatched').textContent = String((st.dispatched || 0) + (st.delivered || 0));
            document.getElementById('kpi-risk').textContent = String(st.riskOrders || 0);

            renderOrdersList(data.orders || []);
          })
          .catch(function () {
            document.getElementById('ad-login-gate').style.display = 'block';
            document.getElementById('ad-main-panel').style.display = 'none';
            document.getElementById('ad-open-pos-btn').style.display = 'none';
            document.getElementById('ad-export-csv-btn').style.display = 'none';
            document.getElementById('ad-logout-btn').style.display = 'none';
            document.getElementById('ad-role-badge').style.display = 'none';
          });
      }

      function updateOrderStage(orderNo, newStage, courierNote, paymentStatus) {
        var payload = { orderNo: orderNo, dispatchStage: newStage, courierNote: courierNote };
        if (paymentStatus && hasPerm('orders:payment')) payload.paymentStatus = paymentStatus;
        fetch('/api/admin/orders', {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify(payload)
        }).then(function (r) { return r.json(); }).then(function () { loadOrders(); });
      }

      function renderOrdersList(orders) {
        var wrap = document.getElementById('ad-orders-list');
        wrap.textContent = '';
        if (!orders.length) {
          var emp = document.createElement('div');
          emp.className = 'ad-panel-box';
          emp.style.textAlign = 'center';
          emp.style.color = '#666';
          emp.textContent = 'No orders matching current filter.';
          wrap.appendChild(emp);
          return;
        }

        orders.forEach(function (ord) {
          var card = document.createElement('div');
          card.className = 'ad-order-card';

          var col1 = document.createElement('div');
          var oNo = document.createElement('p');
          oNo.className = 'ad-ord-no';
          oNo.textContent = ord.orderNo + ' · ' + ord.totalFormatted;
          var badges = document.createElement('div');
          badges.className = 'ad-badge-row';
          var payChip = document.createElement('span');
          payChip.className = 'ad-chip';
          payChip.textContent = ord.paymentStatus || 'COD_PENDING';
          badges.appendChild(payChip);
          var riskScoreVal = Number(ord.riskScore || 0);
          var riskScoreChip = document.createElement('span');
          riskScoreChip.className = 'ad-chip' + (riskScoreVal >= 40 ? ' risk' : '');
          riskScoreChip.textContent = 'Risk: ' + riskScoreVal + '/100';
          badges.appendChild(riskScoreChip);
          if (ord.couponCode) {
            var cpChip = document.createElement('span');
            cpChip.className = 'ad-chip promo';
            cpChip.textContent = 'Promo: ' + ord.couponCode + ' (-Tk ' + ord.discountNum + ')';
            badges.appendChild(cpChip);
          }
          if (ord.tranId || ord.cardType) {
            var sslChip = document.createElement('span');
            sslChip.className = 'ad-chip';
            sslChip.textContent = 'SSLCommerz: ' + (ord.cardType || ord.tranId);
            badges.appendChild(sslChip);
          }
          (ord.riskFlags || []).forEach(function (rf) {
            var rc = document.createElement('span');
            rc.className = 'ad-chip risk';
            rc.textContent = rf;
            badges.appendChild(rc);
          });
          var m1 = document.createElement('p');
          m1.className = 'ad-meta-line';
          m1.textContent = ord.customerName + (ord.phone10 ? ' · +880' + ord.phone10 : '') + (ord.email ? ' · ' + ord.email : '');
          var m2 = document.createElement('p');
          m2.className = 'ad-meta-line';
          m2.textContent = ord.dateText + ' · ' + (ord.channel === 'store' ? 'Banani Store POS' : ord.shippingZone) + ' · ' + (ord.deliveryAddress || 'Studio');
          col1.appendChild(oNo);
          col1.appendChild(badges);
          col1.appendChild(m1);
          col1.appendChild(m2);

          var col2 = document.createElement('div');
          col2.className = 'ad-items-mini';
          (ord.items || []).forEach(function (it) {
            var ch = document.createElement('div');
            ch.className = 'ad-item-chip';
            var im = document.createElement('img');
            im.src = window.verbAccount.resolveExactColorImage(it.handle, it.color, it.image);
            im.alt = it.title;
            var sp = document.createElement('span');
            sp.textContent = it.title + ' (' + it.color + ') × ' + it.qty;
            ch.appendChild(im);
            ch.appendChild(sp);
            col2.appendChild(ch);
          });

          var col3 = document.createElement('div');
          col3.className = 'ad-dispatch-controls';
          var stBtns = document.createElement('div');
          stBtns.className = 'ad-stage-btns';

          var noteIn = document.createElement('input');
          noteIn.type = 'text';
          noteIn.placeholder = 'Courier / Tracking note (e.g. Steadfast #SF-901)';
          noteIn.value = ord.courierNote || '';

          var paySel = document.createElement('select');
          ['COD_PENDING', 'POS_PAID', 'PAID', 'REFUNDED', 'CANCELLED'].forEach(function (ps) {
            var op = document.createElement('option');
            op.value = ps;
            op.textContent = ps;
            if ((ord.paymentStatus || 'COD_PENDING') === ps) op.selected = true;
            paySel.appendChild(op);
          });
          paySel.disabled = !hasPerm('orders:payment');

          [
            { n: 1, lbl: '1. Confirmed' },
            { n: 2, lbl: '2. Quality Check' },
            { n: 3, lbl: '3. Dispatched ✓' },
            { n: 4, lbl: '4. Delivered ✓' }
          ].forEach(function (stObj) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'ad-stage-btn' + (Number(ord.dispatchStage) === stObj.n ? ' active' : '');
            b.textContent = stObj.lbl;
            b.onclick = function () { updateOrderStage(ord.orderNo, stObj.n, noteIn.value.trim(), paySel.value); };
            stBtns.appendChild(b);
          });

          var noteRow = document.createElement('div');
          noteRow.className = 'ad-note-row';
          var saveNoteBtn = document.createElement('button');
          saveNoteBtn.type = 'button';
          saveNoteBtn.className = 'ad-note-save';
          saveNoteBtn.textContent = 'Save Update';
          saveNoteBtn.onclick = function () { updateOrderStage(ord.orderNo, Number(ord.dispatchStage) || 2, noteIn.value.trim(), paySel.value); };
          noteRow.appendChild(noteIn);
          noteRow.appendChild(paySel);
          noteRow.appendChild(saveNoteBtn);

          var fraudRow = document.createElement('div');
          fraudRow.style.display = 'flex';
          fraudRow.style.gap = '6px';
          fraudRow.style.flexWrap = 'wrap';
          if (ord.phone10 && hasPerm('blocklist:write')) {
            var blkPhoneBtn = document.createElement('button');
            blkPhoneBtn.type = 'button';
            blkPhoneBtn.className = 'ad-stage-btn';
            blkPhoneBtn.textContent = 'Block Phone';
            blkPhoneBtn.onclick = function () {
              blockEntityQuick('phone', '0' + ord.phone10, 'Blocked via Order ' + ord.orderNo);
            };
            fraudRow.appendChild(blkPhoneBtn);
          }
          if (ord.email && hasPerm('blocklist:write')) {
            var blkEmailBtn = document.createElement('button');
            blkEmailBtn.type = 'button';
            blkEmailBtn.className = 'ad-stage-btn';
            blkEmailBtn.textContent = 'Block Email';
            blkEmailBtn.onclick = function () {
              blockEntityQuick('email', ord.email, 'Blocked via Order ' + ord.orderNo);
            };
            fraudRow.appendChild(blkEmailBtn);
          }
          if (hasPerm('orders:payment') && (ord.paymentStatus || '') !== 'CANCELLED') {
            var rtoBtn = document.createElement('button');
            rtoBtn.type = 'button';
            rtoBtn.className = 'ad-stage-btn';
            rtoBtn.style.borderColor = '#FECACA';
            rtoBtn.style.color = '#B42318';
            rtoBtn.textContent = 'Mark Cancelled (RTO)';
            rtoBtn.onclick = function () {
              var existingNote = noteIn.value.trim();
              var nextNote = existingNote ? (existingNote + ' · Cancelled RTO') : 'Cancelled RTO';
              updateOrderStage(ord.orderNo, Number(ord.dispatchStage) || 1, nextNote, 'CANCELLED');
            };
            fraudRow.appendChild(rtoBtn);
          }

          col3.appendChild(stBtns);
          col3.appendChild(noteRow);
          if (fraudRow.children.length) col3.appendChild(fraudRow);
          card.appendChild(col1);
          card.appendChild(col2);
          card.appendChild(col3);
          wrap.appendChild(card);
        });
      }

      function loadInventory() {
        var tbody = document.getElementById('ad-inventory-tbody');
        var fb = document.getElementById('ad-inv-feedback');
        fetch('/api/admin/inventory', { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (data) {
          tbody.textContent = '';
          (data.items || []).forEach(function (it) {
            var tr = document.createElement('tr');
            var tdH = document.createElement('td'); tdH.textContent = it.handle;
            var tdT = document.createElement('td'); tdT.textContent = it.title;
            var tdP = document.createElement('td'); tdP.textContent = 'Tk ' + Number(it.priceNum).toLocaleString('en-US');
            var tdQ = document.createElement('td');
            var qIn = document.createElement('input');
            qIn.type = 'number'; qIn.min = '0'; qIn.max = '10000'; qIn.className = 'ad-input'; qIn.style.width = '88px'; qIn.style.height = '34px'; qIn.value = String(it.stockQty);
            tdQ.appendChild(qIn);
            var tdSt = document.createElement('td');
            var badge = document.createElement('span');
            badge.className = 'ad-chip' + (it.stockQty <= it.lowStockThreshold ? ' risk' : '');
            badge.textContent = it.stockQty <= 0 ? 'OUT OF STOCK' : (it.stockQty <= it.lowStockThreshold ? 'LOW STOCK' : 'IN STOCK');
            tdSt.appendChild(badge);
            var tdAc = document.createElement('td');
            var chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = !!it.isActive;
            tdAc.appendChild(chk);
            var tdBtn = document.createElement('td');
            var svBtn = document.createElement('button'); svBtn.type = 'button'; svBtn.className = 'ad-note-save'; svBtn.textContent = 'Save';
            svBtn.disabled = !hasPerm('inventory:write');
            svBtn.onclick = function () {
              fetch('/api/admin/inventory', {
                method: 'PATCH', headers: authHeaders(),
                body: JSON.stringify({ handle: it.handle, stockQty: parseInt(qIn.value, 10) || 0, isActive: !!chk.checked })
              }).then(function (r) { return r.json(); }).then(function (res) {
                fb.style.color = res.ok ? '#1B6B41' : '#B42318';
                fb.textContent = res.ok ? ('Updated stock for ' + it.handle + '.') : (res.error || 'Update denied.');
                if (res.ok) loadInventory();
              });
            };
            tdBtn.appendChild(svBtn);
            tr.appendChild(tdH); tr.appendChild(tdT); tr.appendChild(tdP); tr.appendChild(tdQ); tr.appendChild(tdSt); tr.appendChild(tdAc); tr.appendChild(tdBtn);
            tbody.appendChild(tr);
          });
        });
      }

      function loadCoupons() {
        var tbody = document.getElementById('ad-coupons-tbody');
        fetch('/api/admin/coupons', { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (data) {
          tbody.textContent = '';
          (data.coupons || []).forEach(function (c) {
            var tr = document.createElement('tr');
            var vals = [
              c.code,
              c.discountType === 'PERCENT' ? (c.discountValue + '%') : ('Tk ' + c.discountValue),
              'Tk ' + c.minSpend,
              c.usedCount + ' / ' + c.maxGlobalUses,
              String(c.maxPerUser),
              c.active ? 'ACTIVE' : 'PAUSED'
            ];
            vals.forEach(function (v) { var td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
            var tdAct = document.createElement('td');
            var btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'ad-note-save'; btn.textContent = c.active ? 'Pause' : 'Activate';
            btn.disabled = !hasPerm('coupons:write');
            btn.onclick = function () {
              fetch('/api/admin/coupons', {
                method: 'PATCH', headers: authHeaders(),
                body: JSON.stringify({ code: c.code, active: !c.active })
              }).then(function () { loadCoupons(); });
            };
            tdAct.appendChild(btn);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
          });
        });
      }

      function loadTickets() {
        var box = document.getElementById('ad-tickets-list');
        fetch('/api/admin/tickets', { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (data) {
          box.textContent = '';
          var list = data.tickets || [];
          if (!list.length) {
            var emp = document.createElement('p'); emp.style.color = '#666'; emp.textContent = 'No customer support tickets yet.';
            box.appendChild(emp);
            return;
          }
          list.forEach(function (t) {
            var card = document.createElement('div');
            card.className = 'ad-order-card';
            var c1 = document.createElement('div');
            var h = document.createElement('p'); h.className = 'ad-ord-no'; h.textContent = t.ticketNo + ' · ' + t.orderNo;
            var m = document.createElement('p'); m.className = 'ad-meta-line'; m.textContent = t.email + ' · ' + t.category;
            c1.appendChild(h); c1.appendChild(m);
            var c2 = document.createElement('div');
            var s = document.createElement('p'); s.style.fontWeight = '700'; s.style.margin = '0 0 4px 0'; s.textContent = t.subject;
            var b = document.createElement('p'); b.className = 'ad-meta-line'; b.textContent = t.message;
            c2.appendChild(s); c2.appendChild(b);
            var c3 = document.createElement('div'); c3.className = 'ad-dispatch-controls';
            var sel = document.createElement('select'); sel.className = 'ad-select'; sel.style.height = '34px';
            ['Open', 'In Review', 'Resolved', 'Closed'].forEach(function (st) {
              var o = document.createElement('option'); o.value = st; o.textContent = st;
              if (t.status === st) o.selected = true;
              sel.appendChild(o);
            });
            var rep = document.createElement('input'); rep.type = 'text'; rep.className = 'ad-input'; rep.style.height = '34px'; rep.placeholder = 'Reply to customer...'; rep.value = t.adminReply || '';
            var sv = document.createElement('button'); sv.type = 'button'; sv.className = 'ad-note-save'; sv.textContent = 'Save Reply';
            sv.onclick = function () {
              fetch('/api/admin/tickets', {
                method: 'PATCH', headers: authHeaders(),
                body: JSON.stringify({ ticketNo: t.ticketNo, status: sel.value, adminReply: rep.value.trim() })
              }).then(function () { loadTickets(); });
            };
            c3.appendChild(sel); c3.appendChild(rep); c3.appendChild(sv);
            card.appendChild(c1); card.appendChild(c2); card.appendChild(c3);
            box.appendChild(card);
          });
        });
      }

      function loadStaff() {
        var tbody = document.getElementById('ad-staff-tbody');
        fetch('/api/admin/staff', { headers: authHeaders() }).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
          if (!data || !data.ok) return;
          tbody.textContent = '';
          (data.staff || []).forEach(function (s) {
            var tr = document.createElement('tr');
            [s.staffId, s.displayName, s.role, s.totpEnabled ? 'ENABLED' : 'Optional', s.active ? 'ACTIVE' : 'DISABLED'].forEach(function (v) {
              var td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });
        });
      }

      function blockEntityQuick(entityType, entityValue, reason) {
        fetch('/api/admin/blocklist', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ entityType: entityType, entityValue: entityValue, reason: reason || 'Fraud / Spam enforcement' })
        }).then(function (r) { return r.json(); }).then(function (res) {
          var fb = document.getElementById('ad-blocklist-feedback');
          if (fb) {
            fb.style.color = (res && res.ok) ? '#1B6B41' : '#B42318';
            fb.textContent = (res && res.ok)
              ? ('Blocked ' + entityType + ': ' + entityValue)
              : ((res && res.error) || 'Could not update blocklist.');
          }
          loadOrders();
          if (document.getElementById('ad-pane-blocklist').classList.contains('active')) {
            loadBlocklist();
          }
        });
      }

      function loadBlocklist() {
        var tbody = document.getElementById('ad-blocklist-tbody');
        var fb = document.getElementById('ad-blocklist-feedback');
        fetch('/api/admin/blocklist', { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (data) {
          tbody.textContent = '';
          (data.entries || []).forEach(function (entry) {
            var tr = document.createElement('tr');
            [
              String(entry.entityType || '').toUpperCase(),
              entry.entityValue || '-',
              entry.reason || '-',
              entry.blockedBy || '-',
              entry.createdAt ? new Date(Number(entry.createdAt) * 1000).toLocaleString() : '-'
            ].forEach(function (v) {
              var td = document.createElement('td');
              td.textContent = v;
              tr.appendChild(td);
            });
            var tdAct = document.createElement('td');
            var unBtn = document.createElement('button');
            unBtn.type = 'button';
            unBtn.className = 'ad-note-save';
            unBtn.textContent = 'Unblock';
            unBtn.disabled = !hasPerm('blocklist:write');
            unBtn.onclick = function () {
              fetch('/api/admin/blocklist?id=' + encodeURIComponent(entry.id), {
                method: 'DELETE',
                headers: authHeaders()
              }).then(function (r) { return r.json(); }).then(function (res) {
                if (fb) {
                  fb.style.color = (res && res.ok) ? '#1B6B41' : '#B42318';
                  fb.textContent = (res && res.ok) ? ('Unblocked ' + entry.entityValue) : ((res && res.error) || 'Could not unblock.');
                }
                loadBlocklist();
              });
            };
            tdAct.appendChild(unBtn);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
          });
        });
      }

      function loadAuditLogs() {
        var pGrid = document.getElementById('ad-posture-grid');
        var pDns = document.getElementById('ad-dns-records');
        if (pGrid && pDns) {
          fetch('/api/admin/security-posture', { headers: authHeaders() }).then(function (r) { return r.ok ? r.json() : null; }).then(function (pdata) {
            if (!pdata || !pdata.ok || !pdata.posture) return;
            var pos = pdata.posture;
            pGrid.textContent = '';
            (pos.controls || []).forEach(function (ctrl) {
              var box = document.createElement('div');
              box.style.border = '1px solid #E5E4DE';
              box.style.borderRadius = '6px';
              box.style.padding = '10px 12px';
              box.style.background = ctrl.status === 'PASS' ? '#F3FBF6' : '#FFFBEB';
              var hdr = document.createElement('p');
              hdr.style.margin = '0 0 4px 0';
              hdr.style.fontSize = '0.78rem';
              hdr.style.fontWeight = '700';
              hdr.style.color = ctrl.status === 'PASS' ? '#13733D' : '#9A3412';
              hdr.textContent = '[' + ctrl.status + '] ' + ctrl.label;
              var det = document.createElement('p');
              det.style.margin = '0';
              det.style.fontSize = '0.74rem';
              det.style.color = '#4B5563';
              det.textContent = ctrl.detail || '';
              box.appendChild(hdr);
              box.appendChild(det);
              pGrid.appendChild(box);
            });
            var wk = pos.wellKnown || {};
            var dns = pos.dnsRecommended || {};
            pDns.textContent =
              'Well-Known Files: robots.txt=' + (wk.robotsTxt ? 'OK' : 'MISSING') +
              ' · security.txt=' + (wk.securityTxt ? 'OK' : 'MISSING') +
              ' · mta-sts.txt=' + (wk.mtaStsTxt ? 'OK' : 'MISSING') +
              ' · brand-origins.json=' + (wk.brandOrigins ? 'OK' : 'MISSING') +
              ' | DNS SPF: ' + (dns.spf || '') +
              ' | DMARC: ' + (dns.dmarc || '');
          }).catch(function () {});
        }
        var tbody = document.getElementById('ad-audit-tbody');
        fetch('/api/admin/audit-logs', { headers: authHeaders() }).then(function (r) { return r.json(); }).then(function (data) {
          tbody.textContent = '';
          (data.logs || []).forEach(function (lg) {
            var tr = document.createElement('tr');
            [
              new Date(lg.createdAt * 1000).toLocaleString(),
              lg.actor, lg.action, lg.targetId || '-', lg.ipAddr || '-', JSON.stringify(lg.details || {})
            ].forEach(function (v) {
              var td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });
        });
      }

      document.getElementById('ad-login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var body = { passcode: document.getElementById('ad-passcode-input').value.trim() };
        var sid = document.getElementById('ad-staff-input').value.trim();
        var totp = document.getElementById('ad-totp-input').value.trim();
        if (sid) body.staffId = sid;
        if (totp) body.totpCode = totp;

        fetch('/api/admin/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        }).then(function (r) { return r.json(); }).then(function (res) {
          if (!res || !res.ok) {
            document.getElementById('ad-login-err').textContent = (res && res.error) || 'Invalid credentials.';
            return;
          }
          adminToken = res.token || '';
          sessionStorage.setItem('verb_admin_tok', adminToken);
          document.getElementById('ad-login-err').textContent = '';
          loadOrders();
        });
      });

      document.getElementById('ad-logout-btn').addEventListener('click', function () {
        fetch('/api/admin/logout', { method: 'POST', headers: authHeaders(), body: '{}' })
          .finally(function () {
            adminToken = '';
            sessionStorage.removeItem('verb_admin_tok');
            activePerms = [];
            loadOrders();
          });
      });

      document.getElementById('ad-export-csv-btn').addEventListener('click', function () {
        fetch('/api/admin/orders/export', { headers: authHeaders() })
          .then(function (r) { return r.ok ? r.blob() : null; })
          .then(function (blob) {
            if (!blob) return;
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'verb_orders_export.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          });
      });

      var adminSearchTimer = null;
      document.getElementById('ad-search-input').addEventListener('input', function (e) {
        var val = e.target.value.trim();
        if (adminSearchTimer) clearTimeout(adminSearchTimer);
        adminSearchTimer = setTimeout(function () {
          searchQuery = val;
          loadOrders();
        }, 140);
      });

      document.querySelectorAll('.ad-pill').forEach(function (pill) {
        pill.addEventListener('click', function () {
          document.querySelectorAll('.ad-pill').forEach(function (p) { p.classList.remove('active'); });
          pill.classList.add('active');
          activeStage = pill.getAttribute('data-stage');
          loadOrders();
        });
      });

      document.getElementById('ad-coupon-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var fb = document.getElementById('ad-coupon-feedback');
        fetch('/api/admin/coupons', {
          method: 'POST', headers: authHeaders(),
          body: JSON.stringify({
            code: document.getElementById('cp-code').value.trim(),
            discountType: document.getElementById('cp-type').value,
            discountValue: parseInt(document.getElementById('cp-value').value, 10) || 10,
            minSpend: parseInt(document.getElementById('cp-min').value, 10) || 0,
            maxGlobalUses: parseInt(document.getElementById('cp-global').value, 10) || 100,
            maxPerUser: parseInt(document.getElementById('cp-user').value, 10) || 1,
            expiresDays: parseInt(document.getElementById('cp-days').value, 10) || 0,
            active: true
          })
        }).then(function (r) { return r.json(); }).then(function (res) {
          fb.style.color = res.ok ? '#1B6B41' : '#B42318';
          fb.textContent = res.ok ? ('Saved promo code ' + res.coupon.code) : (res.error || 'Could not create promo.');
          if (res.ok) { document.getElementById('ad-coupon-form').reset(); loadCoupons(); }
        });
      });

      document.getElementById('ad-staff-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var fb = document.getElementById('ad-staff-feedback');
        fetch('/api/admin/staff', {
          method: 'POST', headers: authHeaders(),
          body: JSON.stringify({
            staffId: document.getElementById('st-id').value.trim(),
            displayName: document.getElementById('st-name').value.trim(),
            role: document.getElementById('st-role').value,
            passcode: document.getElementById('st-pass').value,
            totpSecret: document.getElementById('st-totp').value.trim()
          })
        }).then(function (r) { return r.json(); }).then(function (res) {
          fb.style.color = res.ok ? '#1B6B41' : '#B42318';
          fb.textContent = res.ok ? ('Staff account ' + res.staff.staffId + ' saved.') : (res.error || 'Could not save staff.');
          if (res.ok) { document.getElementById('ad-staff-form').reset(); loadStaff(); }
        });
      });

      document.getElementById('ad-blocklist-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var fb = document.getElementById('ad-blocklist-feedback');
        fetch('/api/admin/blocklist', {
          method: 'POST', headers: authHeaders(),
          body: JSON.stringify({
            entityType: document.getElementById('bl-type').value,
            entityValue: document.getElementById('bl-value').value.trim(),
            reason: document.getElementById('bl-reason').value.trim() || 'Manual fraud / spam block'
          })
        }).then(function (r) { return r.json(); }).then(function (res) {
          fb.style.color = res.ok ? '#1B6B41' : '#B42318';
          fb.textContent = res.ok ? ('Blocked ' + res.entry.entityType + ': ' + res.entry.entityValue) : (res.error || 'Could not add blocklist entry.');
          if (res.ok) { document.getElementById('ad-blocklist-form').reset(); loadBlocklist(); }
        });
      });

      // Store POS Modal handlers
      var posModal = document.getElementById('ad-pos-modal');
      document.getElementById('ad-open-pos-btn').onclick = function () { posModal.classList.add('open'); };
      document.getElementById('ad-close-pos').onclick = function () { posModal.classList.remove('open'); };
      document.getElementById('ad-pos-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var handle = posSel.value;
        var p = reg[handle];
        var col = document.getElementById('pos-color').value.trim() || 'Signature';
        fetch('/api/admin/pos-order', {
          method: 'POST', headers: authHeaders(),
          body: JSON.stringify({
            customerName: document.getElementById('pos-name').value.trim(),
            phone: document.getElementById('pos-phone').value.trim(),
            email: document.getElementById('pos-email').value.trim(),
            channel: 'store',
            items: [{
              handle: handle, title: p.title, color: col, priceNum: p.price_num, qty: 1,
              image: window.verbAccount.resolveExactColorImage(handle, col, p.images[0])
            }]
          })
        }).then(function (r) { return r.json(); }).then(function (res) {
          if (res && res.ok) {
            posModal.classList.remove('open');
            document.getElementById('ad-pos-form').reset();
            loadOrders();
          }
        });
      });

      loadOrders();
    })();
  
