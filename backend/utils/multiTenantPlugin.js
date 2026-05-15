function getTenantId(source) {
  if (!source || typeof source !== 'object') {
    return null;
  }

  return source.tenantId || source.tenentId || null;
}

function syncTenantFields(target) {
  const tenantId = getTenantId(target);
  if (!tenantId || !target || typeof target !== 'object') {
    return;
  }

  target.tenantId = tenantId;
  target.tenentId = tenantId;
}

function syncQueryFilter(query) {
  const filter = query.getFilter();

  if (filter && filter.tenantId && !filter.tenentId) {
    filter.tenentId = filter.tenantId;
    delete filter.tenantId;
    query.setQuery(filter);
  }
}

function syncUpdate(update) {
  if (!update || typeof update !== 'object') {
    return;
  }

  const directTenantId = getTenantId(update);
  const setTenantId = getTenantId(update.$set);
  const setOnInsertTenantId = getTenantId(update.$setOnInsert);
  const tenantId = directTenantId || setTenantId || setOnInsertTenantId;

  if (!tenantId) {
    return;
  }

  if (update.$set || update.$setOnInsert || update.$inc || update.$push || update.$pull) {
    update.$set = update.$set || {};
    syncTenantFields(update.$set);

    if (update.$setOnInsert) {
      syncTenantFields(update.$setOnInsert);
    }
    return;
  }

  syncTenantFields(update);
}

function multiTenantPlugin(schema) {
  const hasTenantPath = schema.path('tenantId') || schema.path('tenentId');
  const looksLikeRootSchema = Boolean(schema.options && schema.options.timestamps);

  if (!hasTenantPath && !looksLikeRootSchema) {
    return;
  }

  if (!schema.path('tenantId')) {
    schema.add({
      tenantId: {
        type: String,
        index: true
      }
    });
  }

  if (!schema.path('tenentId')) {
    schema.add({
      tenentId: {
        type: String,
        index: true
      }
    });
  }

  schema.pre('validate', function(next) {
    syncTenantFields(this);
    next();
  });

  schema.pre('save', function(next) {
    syncTenantFields(this);
    next();
  });

  schema.pre('insertMany', function(next, docs) {
    if (Array.isArray(docs)) {
      docs.forEach(syncTenantFields);
    }
    next();
  });

  schema.pre(/^find/, function(next) {
    syncQueryFilter(this);
    next();
  });

  schema.pre('countDocuments', function(next) {
    syncQueryFilter(this);
    next();
  });

  schema.pre('updateOne', function(next) {
    syncQueryFilter(this);
    syncUpdate(this.getUpdate());
    next();
  });

  schema.pre('updateMany', function(next) {
    syncQueryFilter(this);
    syncUpdate(this.getUpdate());
    next();
  });

  schema.pre('findOneAndUpdate', function(next) {
    syncQueryFilter(this);
    syncUpdate(this.getUpdate());
    next();
  });

  schema.pre('deleteOne', function(next) {
    syncQueryFilter(this);
    next();
  });

  schema.pre('deleteMany', function(next) {
    syncQueryFilter(this);
    next();
  });
}

module.exports = multiTenantPlugin;

